import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

type AppRole = "superadmin" | "admin" | "bendahara" | "warga";
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

async function getCallerRoles(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<AppRole[]> {
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  return ((data ?? []) as { role: AppRole }[]).map((r) => r.role);
}

async function getTargetRoles(userId: string): Promise<AppRole[]> {
  const { data } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
  return ((data ?? []) as { role: AppRole }[]).map((r) => r.role);
}

const order: AppRole[] = ["superadmin", "admin", "bendahara", "warga"];
const primaryOf = (rs: AppRole[]): AppRole =>
  (order.find((r) => rs.includes(r)) ?? "warga") as AppRole;

/** List all users with profile + role + email (superadmin or admin). */
export const adminListUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const callerRoles = await getCallerRoles(context.supabase, context.userId);
    if (!callerRoles.some((r) => r === "superadmin" || r === "admin")) {
      throw new Error("Forbidden");
    }
    const [{ data: profiles }, { data: roles }, authRes] = await Promise.all([
      supabaseAdmin.from("profiles").select("*"),
      supabaseAdmin.from("user_roles").select("user_id,role"),
      supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
    ]);
    const emailMap = new Map<string, string>(
      (authRes.data?.users ?? []).map((u) => [u.id, u.email ?? ""]),
    );
    const roleMap = new Map<string, AppRole[]>();
    (roles ?? []).forEach((r: { user_id: string; role: AppRole }) => {
      const arr = roleMap.get(r.user_id) ?? [];
      arr.push(r.role);
      roleMap.set(r.user_id, arr);
    });
    return (profiles ?? []).map((p: ProfileRow) => ({
      ...p,
      email: emailMap.get(p.id) ?? "",
      roles: roleMap.get(p.id) ?? ["warga"],
      primary_role: primaryOf(roleMap.get(p.id) ?? ["warga"]),
    }));
  });

/** Create staff (admin/bendahara) — superadmin only. */
export const adminCreateStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        email: z.string().email(),
        password: z.string().min(8).max(72),
        nama: z.string().min(1).max(100),
        blok_rumah: z.string().max(50).optional().nullable(),
        role: z.enum(["admin", "bendahara"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const callerRoles = await getCallerRoles(context.supabase, context.userId);
    if (!callerRoles.includes("superadmin")) throw new Error("Forbidden");

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { nama: data.nama, blok_rumah: data.blok_rumah ?? null },
    });
    if (error || !created.user) throw new Error(error?.message ?? "Gagal membuat akun");

    const uid = created.user.id;
    // Trigger handle_new_user already inserted profile + warga role; upgrade them.
    await supabaseAdmin
      .from("profiles")
      .update({
        status: "active",
        profile_completed: true,
        approved_at: new Date().toISOString(),
        approved_by: context.userId,
      })
      .eq("id", uid);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", uid);
    await supabaseAdmin.from("user_roles").insert({ user_id: uid, role: data.role });
    return { id: uid };
  });

/** Set the (single) primary role of a user — superadmin only. */
export const adminSetUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        userId: z.string().uuid(),
        role: z.enum(["superadmin", "admin", "bendahara", "warga"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const callerRoles = await getCallerRoles(context.supabase, context.userId);
    if (!callerRoles.includes("superadmin")) throw new Error("Forbidden");
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: data.userId, role: data.role });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Delete a user.
 * - Admin (RT): may only delete users whose ONLY role is "warga".
 * - Superadmin: may delete anyone except themselves.
 */
export const adminDeleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    if (data.userId === context.userId) throw new Error("Tidak bisa menghapus akun sendiri");
    const callerRoles = await getCallerRoles(context.supabase, context.userId);
    const targetRoles = await getTargetRoles(data.userId);
    const isSuper = callerRoles.includes("superadmin");
    const isAdmin = callerRoles.includes("admin");
    if (!isSuper && !isAdmin) throw new Error("Forbidden");
    if (!isSuper) {
      // Admin can only delete warga
      const onlyWarga = targetRoles.length > 0 && targetRoles.every((r) => r === "warga");
      if (!onlyWarga) throw new Error("Admin hanya bisa menghapus warga biasa");
    } else {
      if (targetRoles.includes("superadmin"))
        throw new Error("Tidak bisa menghapus superadmin lain");
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Reset password — superadmin only. */
export const adminResetPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z.object({ userId: z.string().uuid(), newPassword: z.string().min(8).max(72) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const callerRoles = await getCallerRoles(context.supabase, context.userId);
    if (!callerRoles.includes("superadmin")) throw new Error("Forbidden");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      password: data.newPassword,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
