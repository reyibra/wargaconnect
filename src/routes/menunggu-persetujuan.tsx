import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Clock, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/menunggu-persetujuan")({
  head: () => ({ meta: [{ title: "Menunggu Persetujuan — WargaConnect" }] }),
  component: WaitingPage,
});

function WaitingPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const rejected = profile?.status === "rejected";
  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-background via-secondary/40 to-accent/20">
      <Card className="max-w-md w-full p-8 rounded-3xl text-center shadow-elevated">
        <div className="size-14 mx-auto rounded-2xl bg-accent text-primary flex items-center justify-center mb-4">
          <Clock className="size-6" />
        </div>
        <h1 className="font-bold text-xl tracking-tight">
          {rejected ? "Pendaftaran Ditolak" : "Menunggu Persetujuan Admin"}
        </h1>
        <p className="text-sm text-muted-foreground mt-2">
          {rejected
            ? profile?.rejected_reason ||
              "Mohon maaf, pendaftaran Anda belum dapat disetujui. Silakan hubungi pengurus RT."
            : "Pendaftaran Anda sedang diverifikasi oleh admin RT. Anda akan menerima notifikasi setelah akun aktif."}
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={async () => {
              await supabase.auth.signOut();
              navigate({ to: "/login" });
            }}
          >
            <LogOut className="size-4 mr-1.5" /> Keluar
          </Button>
          <Link to="/" className="text-xs text-muted-foreground">
            Kembali ke beranda
          </Link>
        </div>
      </Card>
    </div>
  );
}
