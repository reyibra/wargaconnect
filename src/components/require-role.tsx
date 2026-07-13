import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useAuth, type AppRole, homeForRole } from "@/hooks/use-auth";

export function RequireRole({ allow, children }: { allow: AppRole[]; children: React.ReactNode }) {
  const navigate = useNavigate();
  const { loading, user, roles, primaryRole, rolesLoaded } = useAuth();

  useEffect(() => {
    if (loading || !rolesLoaded) return;
    if (!user) {
      navigate({ to: "/login" });
      return;
    }
    const ok = roles.some((r) => allow.includes(r));
    if (!ok) navigate({ to: homeForRole(primaryRole) });
  }, [loading, user, roles, allow, navigate, primaryRole, rolesLoaded]);

  if (loading || !user || !rolesLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin mr-2" /> Memuat…
      </div>
    );
  }
  if (!roles.some((r) => allow.includes(r))) return null;
  return <>{children}</>;
}
