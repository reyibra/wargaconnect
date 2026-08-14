import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, homeForRole } from "@/hooks/use-auth";
import { AlertCircle, Loader2, ShieldCheck, ArrowLeft, CreditCard, Mail } from "lucide-react";
import { toast } from "sonner";
import { loginByNik } from "@/lib/warga-kk.functions";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Masuk — WargaConnect" },
      {
        name: "description",
        content: "Masuk ke aplikasi WargaConnect dengan NIK terdaftar atau akun pengurus.",
      },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { user, primaryRole, loading, rolesLoaded, profile } = useAuth();

  // Login Mode: 'nik' (Default for Warga) | 'email' (Staff / Pengurus)
  const [mode, setMode] = useState<"nik" | "email">("nik");

  const [nik, setNik] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user || !rolesLoaded) return;
    navigate({ to: homeForRole(primaryRole) });
  }, [user, primaryRole, loading, rolesLoaded, profile, navigate]);

  const submitNik = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const cleanNik = nik.trim();
    if (!/^\d{16}$/.test(cleanNik)) {
      setErr("NIK harus terdiri dari 16 digit angka");
      return;
    }
    if (!password) {
      setErr("Kata sandi wajib diisi");
      return;
    }

    setBusy(true);
    try {
      // 1. Panggil server function untuk verifikasi NIK & Kata Sandi
      const creds = await loginByNik({ data: { nik: cleanNik, password } });

      // 2. Sign in via Supabase client auth
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: creds.email,
        password: creds.password,
      });

      if (signInErr) {
        setErr(signInErr.message);
        toast.error("Gagal masuk", { description: signInErr.message });
      } else {
        toast.success(`Selamat datang kembali, ${creds.nama}!`);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "NIK atau kata sandi tidak valid.";
      setErr(msg);
      toast.error("Gagal Masuk", { description: msg });
    } finally {
      setBusy(false);
    }
  };

  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setErr(error.message);
      toast.error("Gagal masuk", { description: error.message });
      return;
    }
    toast.success("Berhasil masuk");
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex bg-primary text-primary-foreground p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-32 -right-32 size-96 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-32 -left-32 size-96 rounded-full bg-white/10 blur-3xl" />
        <Link to="/" className="flex items-center gap-2.5 relative">
          <img
            src="/apple-touch-icon.png"
            alt="WargaConnect"
            className="size-8 rounded-full object-cover shrink-0 shadow-sm"
          />
          <span className="font-bold text-lg">WargaConnect</span>
        </Link>
        <div className="relative">
          <h1 className="text-4xl font-extrabold tracking-tight text-balance leading-tight">
            Lingkungan yang lebih rapi, dalam satu aplikasi.
          </h1>
          <p className="mt-4 text-primary-foreground/80 max-w-md">
            Warga RT 008/001 dapat langsung masuk menggunakan NIK & Kata Sandi yang terdaftar.
          </p>
        </div>
        <p className="text-xs text-primary-foreground/60 relative">
          © 2026 WargaConnect RT 008/001
        </p>
      </div>

      <div className="flex items-center justify-center p-6 bg-background">
        <Card className="w-full max-w-md p-8 rounded-3xl shadow-card border">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition mb-4"
          >
            <ArrowLeft className="size-4" /> Kembali ke Beranda
          </Link>

          <h2 className="text-2xl font-bold tracking-tight">Masuk Akun</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {mode === "nik"
              ? "Masukkan 16-digit NIK dan Kata Sandi yang terdaftar di RT 008/001."
              : "Masukkan email & password akun pengurus RT 008/001."}
          </p>

          {/* Toggle Mode Login */}
          <div className="grid grid-cols-2 p-1 bg-secondary/50 rounded-2xl mt-5 gap-1">
            <button
              type="button"
              onClick={() => {
                setMode("nik");
                setErr(null);
                setPassword("");
              }}
              className={`py-2 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5 ${
                mode === "nik"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <CreditCard className="size-3.5" />
              Warga (NIK)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("email");
                setErr(null);
                setPassword("");
              }}
              className={`py-2 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5 ${
                mode === "email"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Mail className="size-3.5" />
              Pengurus (Email)
            </button>
          </div>

          {mode === "nik" ? (
            <form className="mt-6 space-y-4" onSubmit={submitNik}>
              <div className="space-y-1.5">
                <Label htmlFor="nik">Nomor Induk Kependudukan (NIK)</Label>
                <Input
                  id="nik"
                  type="text"
                  required
                  maxLength={16}
                  placeholder="Masukkan 16-digit NIK"
                  value={nik}
                  onChange={(e) => setNik(e.target.value.replace(/\D/g, ""))}
                  className="h-12 rounded-xl text-base tracking-wider font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="nik-password">Kata Sandi NIK</Label>
                <Input
                  id="nik-password"
                  type="password"
                  required
                  placeholder="Masukkan Kata Sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 rounded-xl"
                />
                <p className="text-[11px] text-muted-foreground">
                  * Kata sandi awal default:{" "}
                  <code className="bg-secondary px-1 py-0.5 rounded font-mono text-[10px]">
                    Warga_&lt;NIK&gt;_2026
                  </code>{" "}
                  (atau kata sandi yang telah direset).
                </p>
              </div>

              {err && (
                <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 rounded-xl p-3">
                  <AlertCircle className="size-4 shrink-0 mt-0.5" />
                  <span className="text-xs">{err}</span>
                </div>
              )}

              <Button type="submit" disabled={busy} className="w-full h-11 rounded-xl font-medium">
                {busy ? (
                  <>
                    <Loader2 className="size-4 animate-spin mr-2" />
                    Memverifikasi Akun NIK…
                  </>
                ) : (
                  "Masuk dengan NIK & Kata Sandi"
                )}
              </Button>
            </form>
          ) : (
            <form className="mt-6 space-y-4" onSubmit={submitEmail}>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Kata Sandi</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>

              {err && (
                <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 rounded-xl px-3 py-2">
                  <AlertCircle className="size-4 shrink-0" />
                  <span className="text-xs">{err}</span>
                </div>
              )}

              <Button type="submit" disabled={busy} className="w-full h-11 rounded-xl font-medium">
                {busy ? (
                  <>
                    <Loader2 className="size-4 animate-spin mr-2" />
                    Memproses…
                  </>
                ) : (
                  "Masuk dengan Email"
                )}
              </Button>
            </form>
          )}

          <div className="mt-7 pt-6 border-t text-center space-y-3">
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="size-3.5 text-emerald-600" />
              Autentikasi terenkripsi & diverifikasi langsung oleh Data Warga RT 008/001
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
