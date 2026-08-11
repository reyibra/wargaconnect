import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/menunggu-persetujuan")({
  head: () => ({ meta: [{ title: "Status Akun — WargaConnect" }] }),
  component: WaitingPage,
});

function WaitingPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      navigate({ to: "/warga" });
    }
  }, [user, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-background via-secondary/40 to-accent/20">
      <Card className="max-w-md w-full p-8 rounded-3xl text-center shadow-card border space-y-4">
        <div className="size-14 mx-auto rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
          <CheckCircle2 className="size-7" />
        </div>
        <h1 className="font-bold text-xl tracking-tight">Akun Warga Langsung Aktif</h1>
        <p className="text-sm text-muted-foreground">
          Sistem WargaConnect telah menggunakan autentikasi NIK terdaftar. Pendaftaran & persetujuan
          manual (ACC warga) ditiadakan.
        </p>
        <div className="pt-4 flex flex-col gap-2">
          <Button className="rounded-xl font-medium" onClick={() => navigate({ to: "/warga" })}>
            Buka Dashboard Warga <ArrowRight className="size-4 ml-1.5" />
          </Button>
          <Link to="/" className="text-xs text-muted-foreground pt-2">
            Kembali ke Beranda
          </Link>
        </div>
      </Card>
    </div>
  );
}
