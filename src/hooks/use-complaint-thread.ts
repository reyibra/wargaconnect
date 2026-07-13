/**
 * Shared complaint thread logic (R13).
 *
 * Extracted from the two duplicated complaint conversation dialogs:
 * - `ComplaintThread` in `src/routes/admin.tsx` (staff side; notifies the
 *   complaint OWNER).
 * - `KeluhanThreadDialog` in `src/routes/warga.tsx` (warga side; notifies
 *   STAFF / admins).
 *
 * Both dialogs load `complaint_replies`, map author names via
 * `profiles.in("id", ids)`, send a reply, and then insert a notification. The
 * ONLY meaningful difference between the two call sites is the notification
 * recipient — expressed here via `notifyTargets`. Every recipient-specific
 * detail (notification title/body/link, empty/error toast wording, and the
 * name fallback used when a reply author's profile is missing) is derived from
 * `notifyTargets` so behavior stays byte-for-byte identical to each original
 * implementation (Property 13).
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

/** A complaint reply with its author's display name already resolved. */
export type ComplaintReply = {
  id: string;
  isi: string;
  created_at: string;
  user_id: string;
  nama: string;
};

export type UseComplaintThreadOptions = {
  /** Only load/refetch replies while the thread is open (effect gating). */
  open: boolean;
  /**
   * Who receives the notification when a reply is sent:
   * - "owner": notify the complaint owner (`ownerId`) — staff/admin side.
   * - "staff": notify all admins/superadmins — warga side.
   */
  notifyTargets: "owner" | "staff";
  /** The complaint owner's user id (required for `notifyTargets: "owner"`). */
  ownerId?: string;
  /** The complaint title, embedded in the notification body. */
  complaintTitle: string;
};

export type UseComplaintThreadResult = {
  replies: ComplaintReply[];
  text: string;
  setText: (v: string) => void;
  busy: boolean;
  send: () => Promise<void>;
  /** Refetch replies (exposed so callers can wire realtime subscriptions). */
  reload: () => Promise<void>;
};

export function useComplaintThread(
  complaintId: string,
  { open, notifyTargets, ownerId, complaintTitle }: UseComplaintThreadOptions,
): UseComplaintThreadResult {
  const { user, profile } = useAuth();
  const [replies, setReplies] = useState<ComplaintReply[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  // Fallback name for reply authors whose profile is missing. The staff side
  // ("owner" notifications) labelled unknown authors "Pengguna"; the warga side
  // ("staff" notifications) labelled them "Pengurus".
  const nameFallback = notifyTargets === "owner" ? "Pengguna" : "Pengurus";

  const reload = async () => {
    const { data: rs } = await supabase
      .from("complaint_replies")
      .select("id,isi,created_at,user_id")
      .eq("complaint_id", complaintId)
      .order("created_at", { ascending: true });
    const ids = Array.from(new Set((rs ?? []).map((r: { user_id: string }) => r.user_id)));
    let nameMap = new Map<string, string>();
    if (ids.length) {
      const { data: ps } = await supabase.from("profiles").select("id,nama").in("id", ids);
      nameMap = new Map((ps ?? []).map((p: { id: string; nama: string }) => [p.id, p.nama]));
    }
    setReplies(
      (rs ?? []).map((r: { id: string; isi: string; created_at: string; user_id: string }) => ({
        ...r,
        nama: nameMap.get(r.user_id) ?? nameFallback,
      })),
    );
  };

  useEffect(() => {
    if (open) void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, complaintId]);

  const send = async () => {
    if (!user) return;
    if (!text.trim()) {
      // The warga side surfaced an explicit toast for empty replies; the staff
      // side returned silently.
      if (notifyTargets === "staff") toast.error("Pesan balasan tidak boleh kosong");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("complaint_replies").insert({
      complaint_id: complaintId,
      user_id: user.id,
      isi: text.trim(),
    });
    setBusy(false);
    if (error) {
      if (notifyTargets === "staff") toast.error("Gagal mengirim", { description: error.message });
      else toast.error(error.message);
      return;
    }
    if (notifyTargets === "owner") {
      if (ownerId) {
        await supabase.from("notifications").insert({
          user_id: ownerId,
          judul: "Balasan Keluhan",
          isi: `${profile?.nama ?? "Pengurus"} membalas keluhan "${complaintTitle}".`,
          tipe: "info",
          link: "/warga",
        });
      }
    } else {
      const { data: staff } = await supabase
        .from("user_roles")
        .select("user_id")
        .in("role", ["admin", "superadmin"]);
      if (staff?.length) {
        await supabase.from("notifications").insert(
          staff.map((s: { user_id: string }) => ({
            user_id: s.user_id,
            judul: "Balasan dari warga",
            isi: `${profile?.nama ?? "Warga"} membalas keluhan "${complaintTitle}".`,
            tipe: "info",
            link: "/admin",
          })),
        );
      }
    }
    setText("");
    void reload();
  };

  return { replies, text, setText, busy, send, reload };
}
