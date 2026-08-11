import { createFileRoute, Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, CreditCard, ShieldCheck, CheckCircle2 } from "lucide-react";

export function mapSignUpError(message: string): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("registered")) return "Email sudah terdaftar";
  if (m.includes("rate limit")) return "Terlalu banyak percobaan. Coba lagi beberapa saat.";
  if (m.includes("invalid email") || m.includes("valid email"))
    return "Alamat email tidak dapat digunakan. Periksa kembali email Anda.";
  if (m.includes("password")) return "Password tidak memenuhi syarat keamanan. " + message;

  return `Pendaftaran gagal: ${message}`;
}

export const Route = createFileRoute("/register")({
  head: () => ({ meta: [{ title: "Pendaftaran Warga — WargaConnect RT 008/001" }] }),
  component: RegisterPage,
});

export function RegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background via-secondary/40 to-accent/20">
      <Card className="w-full max-w-lg p-8 rounded-3xl shadow-card border space-y-6 text-center">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition justify-center"
        >
          <ArrowLeft className="size-4" /> Kembali ke Beranda
        </Link>

        <div className="size-16 rounded-full bg-primary/10 text-primary mx-auto flex items-center justify-center">
          <CreditCard className="size-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">Pendaftaran Warga Terpusat</h1>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Sistem WargaConnect RT 008/001 saat ini menggunakan sistem pendaftaran terpusat oleh
            **Ketua RT 008/001**.
          </p>
        </div>

        <div className="bg-secondary/40 border border-border/60 rounded-2xl p-4 text-left space-y-3 text-xs text-muted-foreground">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              NIK Anda didaftarkan langsung oleh Ketua RT 008/001 pada Nomor Kartu Keluarga (KK).
            </span>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Tidak ada lagi proses registrasi mandiri atau menunggu persetujuan (ACC warga).
            </span>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Setelah NIK didaftarkan, Anda dapat langsung masuk dengan NIK di menu Masuk Akun.
            </span>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row gap-3">
          <Link to="/login" className="flex-1">
            <Button className="w-full h-11 rounded-xl font-medium">Masuk dengan NIK</Button>
          </Link>
          <Link to="/" className="flex-1">
            <Button variant="outline" className="w-full h-11 rounded-xl font-medium">
              Kembali
            </Button>
          </Link>
        </div>

        <div className="pt-4 border-t flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
          <ShieldCheck className="size-3.5 text-emerald-600" />
          Ketua RT 008/001 — Pengelolaan Data Warga & Kartu Keluarga (KK)
        </div>
      </Card>
    </div>
  );
}
