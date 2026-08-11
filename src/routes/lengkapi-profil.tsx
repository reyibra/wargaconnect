import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, homeForRole } from "@/hooks/use-auth";
import { Loader2, UserCog } from "lucide-react";
import { DatePickerDDMMYYYY } from "@/components/date-picker-ddmmyyyy";

const schema = z.object({
  nik: z.string().regex(/^\d{16}$/, "NIK harus 16 digit angka"),
  tanggal_lahir: z.string().min(1, "Tanggal lahir wajib"),
  jenis_kelamin: z.enum(["L", "P"]),
  alamat_lengkap: z.string().trim().min(8).max(255),
  status_tinggal: z.enum(["pemilik", "kontrak", "keluarga", "kost", "lainnya"]),
  pekerjaan: z.string().trim().min(2).max(80),
  emergency_contact: z
    .string()
    .trim()
    .regex(/^\d{1,13}$/, "Kontak darurat hanya boleh angka (maksimal 13 angka)"),
});

export const Route = createFileRoute("/lengkapi-profil")({
  head: () => ({ meta: [{ title: "Lengkapi Profil — WargaConnect" }] }),
  component: CompletePage,
});

function CompletePage() {
  const navigate = useNavigate();
  const { user, profile, primaryRole, loading } = useAuth();
  const [form, setForm] = useState({
    nik: "",
    tanggal_lahir: "",
    jenis_kelamin: "L" as "L" | "P",
    alamat_lengkap: "",
    status_tinggal: "pemilik" as "pemilik" | "kontrak" | "keluarga" | "kost" | "lainnya",
    pekerjaan: "",
    emergency_contact: "",
  });
  const [ktp, setKtp] = useState<File | null>(null);
  const [avatar, setAvatar] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
    if (profile?.profile_completed) navigate({ to: homeForRole(primaryRole) });
  }, [user, profile, primaryRole, loading, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    if (!user) return;
    setBusy(true);
    try {
      let avatar_url = profile?.avatar_url ?? null;
      let ktp_url: string | null = null;
      if (avatar) {
        const path = `${user.id}/avatar-${Date.now()}`;
        const { error } = await supabase.storage
          .from("avatars")
          .upload(path, avatar, { upsert: true });
        if (error) throw error;
        avatar_url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }
      if (ktp) {
        const path = `${user.id}/ktp-${Date.now()}`;
        const { error } = await supabase.storage.from("ktp").upload(path, ktp, { upsert: true });
        if (error) throw error;
        ktp_url = path;
      }
      const { error: upErr } = await supabase
        .from("profiles")
        .update({
          ...parsed.data,
          avatar_url,
          ktp_url: ktp_url ?? undefined,
          profile_completed: true,
        })
        .eq("id", user.id);
      if (upErr) throw upErr;
      toast.success("Profil berhasil dilengkapi");
      navigate({ to: homeForRole(primaryRole) });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menyimpan profil");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-gradient-to-br from-background via-secondary/40 to-accent/20">
      <Card className="w-full max-w-xl p-7 rounded-3xl shadow-elevated">
        <div className="flex items-center gap-3 mb-5">
          <div className="size-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
            <UserCog className="size-5" />
          </div>
          <div>
            <h1 className="font-bold tracking-tight text-lg">Lengkapi Profil Anda</h1>
            <p className="text-xs text-muted-foreground">
              Data ini diperlukan untuk verifikasi warga.
            </p>
          </div>
        </div>
        <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field label="NIK (16 digit)">
            <Input
              value={form.nik}
              onChange={(e) => setForm({ ...form, nik: e.target.value })}
              maxLength={16}
            />
          </Field>
          <Field label="Tanggal Lahir">
            <div className="mt-1">
              <DatePickerDDMMYYYY
                value={form.tanggal_lahir}
                onChange={(v) => setForm({ ...form, tanggal_lahir: v })}
              />
            </div>
          </Field>
          <Field label="Jenis Kelamin">
            <Select
              value={form.jenis_kelamin}
              onValueChange={(v) => setForm({ ...form, jenis_kelamin: v as "L" | "P" })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="L">Laki-laki</SelectItem>
                <SelectItem value="P">Perempuan</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Status Tinggal">
            <Select
              value={form.status_tinggal}
              onValueChange={(v) =>
                setForm({ ...form, status_tinggal: v as typeof form.status_tinggal })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pemilik">Pemilik Rumah</SelectItem>
                <SelectItem value="kontrak">Kontrak</SelectItem>
                <SelectItem value="keluarga">Keluarga</SelectItem>
                <SelectItem value="kost">Kost</SelectItem>
                <SelectItem value="lainnya">Lainnya</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Pekerjaan" className="md:col-span-1">
            <Input
              value={form.pekerjaan}
              onChange={(e) => setForm({ ...form, pekerjaan: e.target.value })}
            />
          </Field>
          <Field label="Kontak Darurat">
            <Input
              value={form.emergency_contact}
              onChange={(e) =>
                setForm({
                  ...form,
                  emergency_contact: e.target.value.replace(/\D/g, "").slice(0, 13),
                })
              }
              maxLength={13}
              placeholder="081234567890"
            />
          </Field>
          <Field label="Alamat Lengkap" className="md:col-span-2">
            <Textarea
              value={form.alamat_lengkap}
              onChange={(e) => setForm({ ...form, alamat_lengkap: e.target.value })}
              rows={2}
            />
          </Field>
          <Field label="Foto Profil (opsional)">
            <Input
              type="file"
              accept="image/*"
              onChange={(e) => setAvatar(e.target.files?.[0] ?? null)}
            />
          </Field>
          <Field label="Foto KTP (opsional)">
            <Input
              type="file"
              accept="image/*"
              onChange={(e) => setKtp(e.target.files?.[0] ?? null)}
            />
          </Field>
          <div className="md:col-span-2 mt-2">
            <Button type="submit" disabled={busy} className="w-full h-11 rounded-xl">
              {busy ? <Loader2 className="size-4 animate-spin" /> : "Simpan & Lanjutkan"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label className="text-xs font-semibold">{label}</Label>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}
