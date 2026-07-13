import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, UserPlus, ArrowLeft } from "lucide-react";

const schema = z
  .object({
    nama: z.string().trim().min(3, "Nama minimal 3 karakter").max(80),
    email: z.string().trim().email("Email tidak valid").max(120),
    no_hp: z
      .string()
      .trim()
      .regex(/^(\+62|62|0)8[1-9][0-9]{6,11}$/, "Nomor HP Indonesia tidak valid"),
    blok_rumah: z.string().trim().min(1, "Blok / nomor rumah wajib diisi").max(40),
    password: z.string().min(8, "Password minimal 8 karakter").max(72),
    konfirmasi: z.string(),
  })
  .refine((d) => d.password === d.konfirmasi, {
    path: ["konfirmasi"],
    message: "Konfirmasi password tidak sama",
  });

/**
 * Memetakan pesan galat dari Supabase Auth ke pesan Bahasa Indonesia yang ramah.
 * Fungsi murni agar dapat diuji secara terpisah. Pencocokan case-insensitive.
 */
export function mapSignUpError(message: string): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("registered")) return "Email sudah terdaftar";
  if (m.includes("rate limit")) return "Terlalu banyak percobaan. Coba lagi beberapa saat.";
  if (m.includes("invalid"))
    return "Alamat email tidak dapat digunakan. Periksa kembali email Anda.";
  return "Pendaftaran gagal. Silakan coba lagi.";
}

export const Route = createFileRoute("/register")({
  head: () => ({ meta: [{ title: "Daftar Warga — WargaConnect" }] }),
  component: RegisterPage,
});

function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    nama: "",
    email: "",
    no_hp: "",
    blok_rumah: "",
    password: "",
    konfirmasi: "",
  });
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: {
          nama: parsed.data.nama,
          no_hp: parsed.data.no_hp,
          blok_rumah: parsed.data.blok_rumah,
        },
      },
    });
    setLoading(false);
    if (error) {
      toast.error(mapSignUpError(error.message));
      return;
    }
    toast.success("Pendaftaran terkirim. Tunggu persetujuan admin RT.");
    navigate({ to: "/menunggu-persetujuan" });
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-gradient-to-br from-background via-secondary/40 to-accent/20">
      <Card className="w-full max-w-md p-7 rounded-3xl shadow-elevated">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition mb-4"
        >
          <ArrowLeft className="size-4" /> Kembali ke Login
        </Link>
        <div className="flex items-center gap-3 mb-5">
          <div className="size-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
            <UserPlus className="size-5" />
          </div>
          <div>
            <h1 className="font-bold tracking-tight text-lg">Daftar sebagai Warga</h1>
            <p className="text-xs text-muted-foreground">
              Akun akan diaktifkan setelah disetujui admin RT.
            </p>
          </div>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          <Field
            id="nama"
            label="Nama Lengkap"
            value={form.nama}
            onChange={(v) => setForm({ ...form, nama: v })}
          />
          <Field
            id="email"
            label="Email"
            type="email"
            value={form.email}
            onChange={(v) => setForm({ ...form, email: v })}
          />
          <Field
            id="no_hp"
            label="Nomor HP"
            placeholder="08xxxxxxxxxx"
            value={form.no_hp}
            onChange={(v) => setForm({ ...form, no_hp: v })}
          />
          <Field
            id="blok_rumah"
            label="Blok / Nomor Rumah"
            placeholder="Mis. B12 / No. 7"
            value={form.blok_rumah}
            onChange={(v) => setForm({ ...form, blok_rumah: v })}
          />
          <Field
            id="password"
            label="Password"
            type="password"
            value={form.password}
            onChange={(v) => setForm({ ...form, password: v })}
          />
          <Field
            id="konfirmasi"
            label="Konfirmasi Password"
            type="password"
            value={form.konfirmasi}
            onChange={(v) => setForm({ ...form, konfirmasi: v })}
          />
          <Button type="submit" className="w-full h-11 rounded-xl mt-2" disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : "Daftar Sekarang"}
          </Button>
        </form>
        <p className="text-xs text-center text-muted-foreground mt-5">
          Sudah punya akun?{" "}
          <Link to="/login" className="text-primary font-semibold">
            Masuk
          </Link>
        </p>
      </Card>
    </div>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold">
        {label}
      </Label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 rounded-xl"
      />
    </div>
  );
}
