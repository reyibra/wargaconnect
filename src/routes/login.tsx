import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, homeForRole } from "@/hooks/use-auth";
import { AlertCircle, Loader2, ShieldCheck, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Masuk — WargaConnect" },
      {
        name: "description",
        content: "Masuk ke aplikasi WargaConnect untuk mengelola lingkungan RT Anda.",
      },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { user, primaryRole, loading, rolesLoaded, profile } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user || !rolesLoaded) return;
    // Warga: cek status pendaftaran
    if (primaryRole === "warga" && profile && profile.status && profile.status !== "active") {
      navigate({ to: "/menunggu-persetujuan" });
      return;
    }
    if (primaryRole === "warga" && profile && profile.profile_completed === false) {
      navigate({ to: "/lengkapi-profil" });
      return;
    }
    navigate({ to: homeForRole(primaryRole) });
  }, [user, primaryRole, loading, rolesLoaded, profile, navigate]);

  // Hide dashboard placeholder text — bukan demo

  const submit = async (e: React.FormEvent) => {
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
          <div className="size-9 rounded-xl bg-white/15 flex items-center justify-center backdrop-blur">
            <span className="font-bold">W</span>
          </div>
          <span className="font-bold text-lg">WargaConnect</span>
        </Link>
        <div className="relative">
          <h1 className="text-4xl font-extrabold tracking-tight text-balance leading-tight">
            Lingkungan yang lebih rapi, dalam satu aplikasi.
          </h1>
          <p className="mt-4 text-primary-foreground/80 max-w-md">
            Tagihan, pengumuman, dan kas RT — semua transparan dan mudah diakses oleh warga.
          </p>
        </div>
        <p className="text-xs text-primary-foreground/60 relative">© 2026 WargaConnect</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <Card className="w-full max-w-md p-8 rounded-3xl shadow-card">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition mb-4"
          >
            <ArrowLeft className="size-4" /> Kembali
          </Link>
          <h2 className="text-2xl font-bold tracking-tight">Selamat datang kembali</h2>
          <p className="text-sm text-muted-foreground mt-1.5">
            Masuk dengan akun Anda untuk melanjutkan.
          </p>

          <form className="mt-7 space-y-4" onSubmit={submit}>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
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
                placeholder="••••••••"
                className="h-11 rounded-xl"
              />
            </div>
            {err && (
              <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 rounded-xl px-3 py-2">
                <AlertCircle className="size-4" /> {err}
              </div>
            )}
            <Button type="submit" disabled={busy} className="w-full h-11 rounded-xl">
              {busy ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-2" />
                  Memproses…
                </>
              ) : (
                "Masuk"
              )}
            </Button>
          </form>

          <div className="mt-7 pt-6 border-t text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              Belum punya akun?{" "}
              <Link to="/register" className="text-primary font-semibold hover:underline">
                Daftar sebagai warga
              </Link>
            </p>
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="size-3.5" />
              Login terenkripsi dan diverifikasi oleh pengurus RT
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
