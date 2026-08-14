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
    const [{ data: profiles }, { data: roles }, authRes, { data: dwList }] = await Promise.all([
      supabaseAdmin.from("profiles").select("*"),
      supabaseAdmin.from("user_roles").select("user_id,role"),
      supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
      supabaseAdmin.from("data_warga" as never).select("nik,user_id,no_kk"),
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

    const kkByNik = new Map<string, string>();
    const kkByUserId = new Map<string, string>();
    (
      (dwList ?? []) as { nik: string | null; user_id: string | null; no_kk: string | null }[]
    ).forEach((dw) => {
      if (dw.no_kk) {
        if (dw.nik?.trim()) kkByNik.set(dw.nik.trim(), dw.no_kk);
        if (dw.user_id) kkByUserId.set(dw.user_id, dw.no_kk);
      }
    });

    return (profiles ?? []).map((p: ProfileRow) => {
      const cleanNik = p.nik?.trim();
      const no_kk = (cleanNik ? kkByNik.get(cleanNik) : null) || kkByUserId.get(p.id) || null;
      return {
        ...p,
        status: "ACTIVE",
        no_kk,
        email: emailMap.get(p.id) ?? "",
        roles: roleMap.get(p.id) ?? ["warga"],
        primary_role: primaryOf(roleMap.get(p.id) ?? ["warga"]),
      };
    });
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
      // Admin can only delete regular residents (not staff or superadmin)
      const isStaffOrSuper = targetRoles.some(
        (r) => r === "admin" || r === "bendahara" || r === "superadmin",
      );
      if (isStaffOrSuper) throw new Error("Admin hanya bisa menghapus warga biasa");
    } else {
      if (targetRoles.includes("superadmin"))
        throw new Error("Tidak bisa menghapus superadmin lain");
    }
    // 1. Ambil profile untuk mengecek NIK pengguna yang akan dihapus
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("nik")
      .eq("id", data.userId)
      .maybeSingle();

    const cleanNik = prof?.nik?.trim();

    // 2. Hapus data_warga yang terkait (berdasarkan user_id maupun NIK)
    await supabaseAdmin
      .from("data_warga" as never)
      .delete()
      .eq("user_id", data.userId);
    if (cleanNik) {
      await supabaseAdmin
        .from("data_warga" as never)
        .delete()
        .eq("nik", cleanNik);
    }

    // 3. Hapus profil & user_roles
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
    await supabaseAdmin.from("profiles").delete().eq("id", data.userId);

    // 4. Hapus user dari auth.users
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

/** Get staff names (admin and bendahara) — open to any authenticated user. */
export const getRtStaffNames = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id,nama"),
      supabaseAdmin.from("user_roles").select("user_id,role").in("role", ["admin", "bendahara"]),
    ]);

    const adminRole = (roles ?? []).find((r) => r.role === "admin");
    const bendaharaRole = (roles ?? []).find((r) => r.role === "bendahara");

    let adminName = "";
    let bendaharaName = "";

    if (adminRole) {
      const p = (profiles ?? []).find((x) => x.id === adminRole.user_id);
      if (p) adminName = p.nama;
    }
    if (bendaharaRole) {
      const p = (profiles ?? []).find((x) => x.id === bendaharaRole.user_id);
      if (p) bendaharaName = p.nama;
    }

    return { adminName, bendaharaName };
  });

/** Get active RT warga list (only citizens whose NIK is registered in Ketua RT's data_warga, excluding superadmin) */
export const getRtWargaList = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const [{ data: dwList }, { data: profiles }, { data: roles }] = await Promise.all([
      supabaseAdmin.from("data_warga" as never).select("id,nik,user_id,nama,blok_rumah"),
      supabaseAdmin.from("profiles").select("id,nama,blok_rumah,status,nik").eq("status", "active"),
      supabaseAdmin.from("user_roles").select("user_id,role"),
    ]);

    const superadminIds = new Set(
      (roles ?? []).filter((r) => r.role === "superadmin").map((r) => r.user_id),
    );

    const dwItems = (dwList ?? []) as {
      id: string;
      nik: string;
      user_id: string | null;
      nama: string;
      blok_rumah: string | null;
    }[];

    const profileMapByUserId = new Map<
      string,
      { id: string; nama: string; blok_rumah: string | null }
    >();
    const profileMapByNik = new Map<
      string,
      { id: string; nama: string; blok_rumah: string | null }
    >();

    (profiles ?? []).forEach((p) => {
      if (superadminIds.has(p.id)) return;
      profileMapByUserId.set(p.id, { id: p.id, nama: p.nama, blok_rumah: p.blok_rumah });
      if (p.nik) {
        profileMapByNik.set(p.nik.trim(), { id: p.id, nama: p.nama, blok_rumah: p.blok_rumah });
      }
    });

    const result: { id: string; nama: string; blok_rumah: string | null }[] = [];
    const addedIds = new Set<string>();

    for (const dw of dwItems) {
      const cleanNik = dw.nik?.trim();
      const matchedProfile =
        (dw.user_id ? profileMapByUserId.get(dw.user_id) : null) ||
        (cleanNik ? profileMapByNik.get(cleanNik) : null);

      if (matchedProfile) {
        if (!addedIds.has(matchedProfile.id)) {
          addedIds.add(matchedProfile.id);
          result.push(matchedProfile);
        }
      } else {
        const targetId = dw.user_id || dw.id;
        if (!addedIds.has(targetId)) {
          addedIds.add(targetId);
          result.push({
            id: targetId,
            nama: dw.nama,
            blok_rumah: dw.blok_rumah,
          });
        }
      }
    }

    return result;
  });
