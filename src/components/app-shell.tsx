import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { rupiah, waktuRelatif } from "@/lib/format";
import {
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuBadge,
  SidebarTrigger,
  SidebarInset,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { useSidebar } from "@/components/ui/sidebar-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Bell,
  LogOut,
  ChevronRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  ScrollText,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

// ============================================================
// Types
// ============================================================
export type NavItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
};

export type AppShellProps = {
  role: AppRole;
  roleLabel: string;
  accentColor?: string;
  nav: NavItem[];
  activeKey: string;
  onNavChange: (key: string) => void;
  children: React.ReactNode;
  /** Optional: extra content below the notification panel */
  extraPanels?: React.ReactNode;
};

// ============================================================
// Notification types
// ============================================================
type Notif = {
  id: string;
  judul: string;
  isi: string | null;
  tipe: string;
  link: string | null;
  read: boolean;
  created_at: string;
};

type ActivityLog = {
  id: string;
  aksi: string;
  entitas: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  user_id: string | null;
};

// ============================================================
// Notification Panel (Sheet from right)
// ============================================================
function NotifPanel({
  open,
  onOpenChange,
  notifs,
  onRead,
  onReadAll,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  notifs: Notif[];
  onRead: (id: string) => void;
  onReadAll: () => void;
}) {
  const unread = notifs.filter((n) => !n.read).length;

  const iconForType = (t: string) => {
    if (t === "alert") return <AlertCircle className="size-4 text-warning-foreground" />;
    if (t === "payment") return <CheckCircle2 className="size-4 text-success" />;
    if (t === "success") return <CheckCircle2 className="size-4 text-success" />;
    if (t === "warning") return <AlertCircle className="size-4 text-destructive" />;
    return <Info className="size-4 text-info" />;
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[380px] sm:w-[420px] p-0 gap-0">
        <SheetHeader className="px-5 py-4 border-b">
          <div className="flex items-center justify-between">
            <SheetTitle className="text-base">Notifikasi</SheetTitle>
            {unread > 0 && (
              <Button variant="ghost" size="sm" onClick={onReadAll} className="text-xs h-7 px-2">
                Tandai semua dibaca
              </Button>
            )}
          </div>
          <SheetDescription className="sr-only">Daftar notifikasi Anda</SheetDescription>
        </SheetHeader>
        <div className="overflow-y-auto flex-1 max-h-[calc(100vh-80px)]">
          {notifs.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground text-sm">
              <Bell className="size-8 mx-auto mb-2 opacity-40" />
              Belum ada notifikasi
            </div>
          ) : (
            <div className="divide-y">
              {notifs.map((n) => (
                <button
                  key={n.id}
                  onClick={() => !n.read && onRead(n.id)}
                  className={`w-full text-left px-5 py-3.5 flex gap-3 hover:bg-secondary/50 transition ${!n.read ? "bg-accent/30" : ""}`}
                >
                  <div className="size-9 rounded-lg bg-secondary flex items-center justify-center shrink-0 mt-0.5">
                    {iconForType(n.tipe)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-tight">{n.judul}</p>
                    {n.isi && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.isi}</p>
                    )}
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {waktuRelatif(n.created_at)}
                    </p>
                  </div>
                  {!n.read && <div className="size-2 rounded-full bg-primary mt-1.5 shrink-0" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ============================================================
// Activity Log Panel (Sheet from right)
// ============================================================
function LogPanel({
  open,
  onOpenChange,
  logs,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  logs: ActivityLog[];
}) {
  const labelFor = (aksi: string) => {
    const map: Record<string, string> = {
      approve_user: "Menyetujui pendaftaran warga",
      reject_user: "Menolak pendaftaran warga",
      create_bill: "Membuat tagihan baru",
      approve_bill: "Menyetujui tagihan",
      reject_bill: "Menolak tagihan",
      verify_payment: "Memverifikasi pembayaran",
      reject_payment: "Menolak pembayaran",
      create_expense_request: "Mengajukan pengeluaran",
      approve_expense: "Menyetujui pengeluaran",
      reject_expense: "Menolak pengeluaran",
      create_announcement: "Membuat pengumuman",
      update_announcement: "Mengupdate pengumuman",
      update_complaint_status: "Mengubah status keluhan",
      create_transaction: "Mencatat transaksi kas",
    };
    return map[aksi] ?? aksi.replace(/_/g, " ");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[380px] sm:w-[420px] p-0 gap-0">
        <SheetHeader className="px-5 py-4 border-b">
          <SheetTitle className="text-base">Log Aktivitas</SheetTitle>
          <SheetDescription className="sr-only">Riwayat aktivitas sistem</SheetDescription>
        </SheetHeader>
        <div className="overflow-y-auto flex-1 max-h-[calc(100vh-80px)]">
          {logs.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground text-sm">
              <ScrollText className="size-8 mx-auto mb-2 opacity-40" />
              Belum ada aktivitas
            </div>
          ) : (
            <div className="divide-y">
              {logs.map((l) => (
                <div key={l.id} className="px-5 py-3.5 flex gap-3">
                  <div className="size-9 rounded-lg bg-secondary flex items-center justify-center shrink-0 mt-0.5">
                    <ScrollText className="size-4 text-muted-foreground" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-tight">{labelFor(l.aksi)}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {waktuRelatif(l.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ============================================================
// Inner shell (uses useSidebar, must be inside SidebarProvider)
// ============================================================
function AppShellInner({
  role,
  roleLabel,
  accentColor = "bg-primary",
  nav,
  activeKey,
  onNavChange,
  children,
}: AppShellProps) {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { isMobile, setOpenMobile } = useSidebar();

  // Notifications state
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [logs, setLogs] = useState<ActivityLog[]>([]);

  const userId = profile?.id;

  // Load notifications
  const loadNotifs = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from("notifications")
      .select("id,judul,isi,tipe,link,read,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    setNotifs((data ?? []) as Notif[]);
  }, [userId]);

  // Load activity logs
  const loadLogs = useCallback(async () => {
    if (!userId) return;
    let query = supabase
      .from("activity_logs")
      .select("id,aksi,entitas,metadata,created_at,user_id")
      .order("created_at", { ascending: false })
      .limit(50);

    // Non-superadmin hanya lihat log sendiri (RLS juga filter, tapi ini untuk konsistensi UI)
    if (role !== "superadmin") {
      query = query.eq("user_id", userId);
    }

    const { data } = await query;
    setLogs((data ?? []) as ActivityLog[]);
  }, [userId, role]);

  useEffect(() => {
    void loadNotifs();
    void loadLogs();
  }, [loadNotifs, loadLogs]);

  // Realtime notifications
  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel(`notif-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => void loadNotifs(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [userId, loadNotifs]);

  const unreadCount = notifs.filter((n) => !n.read).length;

  const markRead = async (id: string) => {
    await supabase.from("notifications").update({ read: true }).eq("id", id);
    setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllRead = async () => {
    const ids = notifs.filter((n) => !n.read).map((n) => n.id);
    if (ids.length === 0) return;
    await supabase.from("notifications").update({ read: true }).in("id", ids);
    setNotifs((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const onLogout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/login" });
  };

  // Sidebar nav badge counts from notifications/log (tasks pending)
  const navBadges: Record<string, number> = {};
  // ponnytail: badge counts are passed via nav[].badge from parent

  return (
    <div className="flex min-h-screen w-full">
      {/* Sidebar */}
      <Sidebar side="left" variant="sidebar" collapsible="icon" className="border-r">
        <SidebarHeader className="p-4">
          <div className="flex items-center gap-2.5">
            <div className={`size-9 rounded-xl ${accentColor} flex items-center justify-center`}>
              <span className="text-primary-foreground font-bold text-sm">W</span>
            </div>
            <div className="group-data-[collapsible=icon]:hidden">
              <p className="font-bold leading-tight text-sm">WargaConnect</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                {roleLabel}
              </p>
            </div>
          </div>
        </SidebarHeader>

        <SidebarSeparator />

        <SidebarContent>
          <SidebarMenu>
            {nav.map((item) => (
              <SidebarMenuItem key={item.key}>
                <SidebarMenuButton
                  isActive={activeKey === item.key}
                  onClick={() => {
                    onNavChange(item.key);
                    if (isMobile) setOpenMobile(false);
                  }}
                  tooltip={item.label}
                >
                  <item.icon className="size-4" />
                  <span>{item.label}</span>
                </SidebarMenuButton>
                {(item.badge ?? 0) > 0 && (
                  <SidebarMenuBadge>
                    <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold">
                      {(item.badge ?? 0) > 99 ? "99+" : item.badge}
                    </span>
                  </SidebarMenuBadge>
                )}
              </SidebarMenuItem>
            ))}

            {/* Activity Log nav item */}
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={() => {
                  setLogOpen(true);
                  if (isMobile) setOpenMobile(false);
                }}
                tooltip="Log Aktivitas"
              >
                <ScrollText className="size-4" />
                <span>Log Aktivitas</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarContent>

        <SidebarSeparator />

        <SidebarFooter className="p-3">
          <div className="flex items-center gap-2 p-2">
            <div className="size-8 rounded-full bg-accent text-accent-foreground flex items-center justify-center font-bold text-xs shrink-0">
              {(profile?.nama ?? "U").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
              <p className="text-xs font-semibold truncate">{profile?.nama ?? "User"}</p>
              <p className="text-[10px] text-muted-foreground truncate">{roleLabel}</p>
            </div>
            <button
              onClick={onLogout}
              title="Keluar"
              className="size-7 rounded-md hover:bg-secondary flex items-center justify-center shrink-0 group-data-[collapsible=icon]:hidden"
            >
              <LogOut className="size-3.5 text-muted-foreground" />
            </button>
          </div>
        </SidebarFooter>
      </Sidebar>

      {/* Main content */}
      <SidebarInset>
        {/* Topbar */}
        <header className="h-14 bg-card/80 backdrop-blur-xl border-b sticky top-0 z-30 flex items-center justify-between px-4 md:px-6">
          <div className="flex items-center gap-3">
            <SidebarTrigger className="size-8" />
            <div>
              <h1 className="text-base font-bold tracking-tight">
                {nav.find((n) => n.key === activeKey)?.label ?? "Dashboard"}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Notification bell */}
            <Button
              variant="ghost"
              size="icon"
              className="relative size-9 rounded-xl"
              onClick={() => setNotifOpen(true)}
            >
              <Bell className="size-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Button>
            {/* Logout on desktop */}
            <Button
              variant="ghost"
              size="icon"
              className="size-9 rounded-xl hidden md:flex"
              onClick={onLogout}
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </header>

        {/* Page content */}
        <div className="flex-1 p-4 md:p-6 lg:p-8">{children}</div>
      </SidebarInset>

      {/* Panels */}
      <NotifPanel
        open={notifOpen}
        onOpenChange={setNotifOpen}
        notifs={notifs}
        onRead={markRead}
        onReadAll={markAllRead}
      />
      <LogPanel open={logOpen} onOpenChange={setLogOpen} logs={logs} />
    </div>
  );
}

// ============================================================
// Exported wrapper (provides SidebarProvider)
// ============================================================
export function AppShell(props: AppShellProps) {
  return (
    <SidebarProvider defaultOpen={true}>
      <AppShellInner {...props} />
    </SidebarProvider>
  );
}
