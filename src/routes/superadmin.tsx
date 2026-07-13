import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { RequireRole } from "@/components/require-role";
import { rupiah, waktuRelatif, exportCsv } from "@/lib/format";
import {
  Crown,
  Users,
  Receipt,
  Wallet,
  Activity,
  LogOut,
  ShieldCheck,
  Plus,
  Trash2,
  KeyRound,
  UserCog,
  Loader2,
  Search,
  AlertTriangle,
  Download,
  Filter,
} from "lucide-react";
import { toast } from "sonner";
import { StatCardsSkeleton, TableSkeleton } from "@/components/loading-skeletons";
import { EmptyState } from "@/components/empty-state";
import {
  adminListUsers,
  adminCreateStaff,
  adminSetUserRole,
  adminDeleteUser,
  adminResetPassword,
} from "@/lib/admin-users.functions";

export const Route = createFileRoute("/superadmin")({
  head: () => ({
    meta: [{ title: "Owner Panel — WargaConnect" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <RequireRole allow={["superadmin"]}>
      <SuperAdminPanel />
    </RequireRole>
  ),
  errorComponent: ({ error, reset }) => (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <div className="size-14 rounded-2xl bg-destructive/10 text-destructive mx-auto flex items-center justify-center mb-4">
          <AlertTriangle className="size-6" />
        </div>
        <h2 className="text-lg font-semibold">Gagal memuat Owner Panel</h2>
        <p className="text-sm text-muted-foreground mt-1">{error.message}</p>
        <Button className="mt-4 rounded-xl" onClick={reset}>
          Coba Lagi
        </Button>
      </div>
    </div>
  ),
});

type Section = "overview" | "users" | "logs";

function SuperAdminPanel() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [section, setSection] = useState<Section>("overview");
  const onLogout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/login" });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-secondary/40 to-accent/20">
      <header className="px-8 py-5 border-b bg-card/60 backdrop-blur-xl flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-xl bg-foreground text-background flex items-center justify-center">
            <Crown className="size-5" />
          </div>
          <div>
            <p className="font-bold tracking-tight">Owner Control Panel</p>
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider">
              Full system access
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="secondary" className="rounded-full">
            {profile?.nama}
          </Badge>
          <Button variant="outline" size="sm" className="rounded-xl" onClick={onLogout}>
            <LogOut className="size-4 mr-1" />
            Keluar
          </Button>
        </div>
      </header>

      <main className="p-8 max-w-7xl mx-auto">
        <Tabs value={section} onValueChange={(v) => setSection(v as Section)}>
          <TabsList className="rounded-xl">
            <TabsTrigger value="overview" className="rounded-lg">
              Overview
            </TabsTrigger>
            <TabsTrigger value="users" className="rounded-lg">
              Manajemen Pengguna
            </TabsTrigger>
            <TabsTrigger value="logs" className="rounded-lg">
              Activity Logs
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="mt-6">
            <OverviewTab />
          </TabsContent>
          <TabsContent value="users" className="mt-6">
            <UsersTab />
          </TabsContent>
          <TabsContent value="logs" className="mt-6">
            <LogsTab />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function OverviewTab() {
  const [stats, setStats] = useState({
    users: 0,
    payments: 0,
    kas: 0,
    anns: 0,
    complaints: 0,
    bills: 0,
  });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      const [
        { count: u },
        { count: p },
        { data: txs },
        { count: a },
        { count: cp },
        { count: bl },
      ] = await Promise.all([
        supabase.from("profiles").select("*", { count: "exact", head: true }),
        supabase.from("payments").select("*", { count: "exact", head: true }),
        supabase.from("finance_transactions").select("tipe,nominal"),
        supabase.from("announcements").select("*", { count: "exact", head: true }),
        supabase.from("complaints").select("*", { count: "exact", head: true }),
        supabase.from("bills").select("*", { count: "exact", head: true }),
      ]);
      const kas = (txs ?? []).reduce(
        (s: number, t: { tipe: string; nominal: number }) =>
          s + (t.tipe === "masuk" ? Number(t.nominal) : -Number(t.nominal)),
        0,
      );
      setStats({
        users: u ?? 0,
        payments: p ?? 0,
        kas,
        anns: a ?? 0,
        complaints: cp ?? 0,
        bills: bl ?? 0,
      });
      setLoading(false);
    })();
  }, []);

  if (loading) return <StatCardsSkeleton count={6} />;

  const cards = [
    { l: "Total User", v: stats.users, i: Users },
    { l: "Total Tagihan", v: stats.bills, i: Receipt },
    { l: "Total Pembayaran", v: stats.payments, i: Receipt },
    { l: "Saldo Kas Sistem", v: rupiah(stats.kas), i: Wallet },
    { l: "Pengumuman", v: stats.anns, i: Activity },
    { l: "Keluhan", v: stats.complaints, i: ShieldCheck },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
      {cards.map((c) => (
        <Card key={c.l} className="p-5 rounded-2xl">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
              {c.l}
            </p>
            <c.i className="size-4 text-muted-foreground" />
          </div>
          <p className="text-2xl font-extrabold mt-2 tracking-tight">{c.v}</p>
        </Card>
      ))}
    </div>
  );
}

type AppRole = "superadmin" | "admin" | "bendahara" | "warga";
type UserRow = {
  id: string;
  nama: string;
  blok_rumah: string | null;
  no_hp: string | null;
  email: string;
  status: string | null;
  roles: AppRole[];
  primary_role: AppRole;
  created_at: string;
};

function UsersTab() {
  const { user: me } = useAuth();
  const list = useServerFn(adminListUsers);
  const createFn = useServerFn(adminCreateStaff);
  const setRoleFn = useServerFn(adminSetUserRole);
  const deleteFn = useServerFn(adminDeleteUser);
  const resetFn = useServerFn(adminResetPassword);

  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filterRole, setFilterRole] = useState<"all" | AppRole>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [roleFor, setRoleFor] = useState<UserRow | null>(null);
  const [pwFor, setPwFor] = useState<UserRow | null>(null);
  const [deleteFor, setDeleteFor] = useState<UserRow | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const data = await list();
      setUsers(data as UserRow[]);
    } catch (e) {
      toast.error("Gagal memuat", { description: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, [list]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const filtered = useMemo(
    () =>
      users.filter((u) => {
        if (filterRole !== "all" && u.primary_role !== filterRole) return false;
        const s = q.toLowerCase();
        if (!s) return true;
        return (
          u.nama.toLowerCase().includes(s) ||
          u.email.toLowerCase().includes(s) ||
          (u.blok_rumah ?? "").toLowerCase().includes(s)
        );
      }),
    [users, q, filterRole],
  );

  const doCreate = async (d: {
    email: string;
    password: string;
    nama: string;
    blok_rumah: string;
    role: "admin" | "bendahara";
  }) => {
    setBusy(true);
    try {
      await createFn({ data: { ...d, blok_rumah: d.blok_rumah || null } });
      toast.success("Akun staf dibuat");
      setCreateOpen(false);
      await reload();
    } catch (e) {
      toast.error("Gagal membuat", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const doSetRole = async (role: AppRole) => {
    if (!roleFor) return;
    setBusy(true);
    try {
      await setRoleFn({ data: { userId: roleFor.id, role } });
      toast.success("Role diperbarui");
      setRoleFor(null);
      await reload();
    } catch (e) {
      toast.error("Gagal", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    if (!deleteFor) return;
    setBusy(true);
    try {
      await deleteFn({ data: { userId: deleteFor.id } });
      toast.success(`${deleteFor.nama} dihapus`);
      setDeleteFor(null);
      await reload();
    } catch (e) {
      toast.error("Gagal menghapus", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const doReset = async (pw: string) => {
    if (!pwFor) return;
    setBusy(true);
    try {
      await resetFn({ data: { userId: pwFor.id, newPassword: pw } });
      toast.success("Password direset");
      setPwFor(null);
    } catch (e) {
      toast.error("Gagal", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6 rounded-2xl">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xs">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama, email, blok…"
              className="pl-9 rounded-xl"
            />
          </div>
          <Select value={filterRole} onValueChange={(v) => setFilterRole(v as typeof filterRole)}>
            <SelectTrigger className="w-40 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Role</SelectItem>
              <SelectItem value="superadmin">Superadmin</SelectItem>
              <SelectItem value="admin">Admin RT</SelectItem>
              <SelectItem value="bendahara">Bendahara</SelectItem>
              <SelectItem value="warga">Warga</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button className="rounded-xl" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4 mr-1" />
          Buat Staf
        </Button>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b">
              <tr>
                <th className="py-3 px-2">Nama</th>
                <th>Email</th>
                <th>Blok</th>
                <th>Role</th>
                <th>Status</th>
                <th className="text-right pr-2">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((u) => {
                const isMe = u.id === me?.id;
                return (
                  <tr key={u.id} className="hover:bg-secondary/40">
                    <td className="py-3 px-2 font-medium">
                      {u.nama}{" "}
                      {isMe && <span className="text-[10px] text-muted-foreground">(Anda)</span>}
                    </td>
                    <td className="text-muted-foreground">{u.email}</td>
                    <td>{u.blok_rumah || "—"}</td>
                    <td>
                      <Badge variant="secondary" className="rounded-md uppercase text-[10px]">
                        {u.primary_role}
                      </Badge>
                    </td>
                    <td>
                      <Badge
                        variant={u.status === "active" ? "secondary" : "outline"}
                        className="rounded-md uppercase text-[10px]"
                      >
                        {u.status ?? "—"}
                      </Badge>
                    </td>
                    <td className="text-right pr-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-lg"
                        onClick={() => setRoleFor(u)}
                        title="Ubah role"
                      >
                        <UserCog className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-lg"
                        onClick={() => setPwFor(u)}
                        title="Reset password"
                      >
                        <KeyRound className="size-3.5" />
                      </Button>
                      {!isMe && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg text-destructive"
                          onClick={() => setDeleteFor(u)}
                          title="Hapus"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                    Tidak ada pengguna.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <CreateStaffDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={doCreate}
        busy={busy}
      />
      <RoleDialog
        target={roleFor}
        onOpenChange={(o) => !o && setRoleFor(null)}
        onConfirm={doSetRole}
        busy={busy}
      />
      <ResetPasswordDialog
        target={pwFor}
        onOpenChange={(o) => !o && setPwFor(null)}
        onConfirm={doReset}
        busy={busy}
      />

      <AlertDialog open={!!deleteFor} onOpenChange={(o) => !o && setDeleteFor(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus akun {deleteFor?.nama}?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini akan menghapus akun pengguna beserta seluruh data terkait dan tidak dapat
              dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={doDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? "Menghapus…" : "Ya, hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function CreateStaffDialog({
  open,
  onOpenChange,
  onSubmit,
  busy,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSubmit: (d: {
    email: string;
    password: string;
    nama: string;
    blok_rumah: string;
    role: "admin" | "bendahara";
  }) => void;
  busy: boolean;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nama, setNama] = useState("");
  const [blok, setBlok] = useState("");
  const [role, setRole] = useState<"admin" | "bendahara">("admin");
  useEffect(() => {
    if (open) {
      setEmail("");
      setPassword("");
      setNama("");
      setBlok("");
      setRole("admin");
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Buat Akun Staf</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Nama Lengkap</Label>
            <Input
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              className="mt-1.5 rounded-xl"
            />
          </div>
          <div>
            <Label>Email</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 rounded-xl"
            />
          </div>
          <div>
            <Label>Password (min. 8 karakter)</Label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 rounded-xl"
            />
          </div>
          <div>
            <Label>Blok Rumah (opsional)</Label>
            <Input
              value={blok}
              onChange={(e) => setBlok(e.target.value)}
              className="mt-1.5 rounded-xl"
            />
          </div>
          <div>
            <Label>Role</Label>
            <Select value={role} onValueChange={(v: "admin" | "bendahara") => setRole(v)}>
              <SelectTrigger className="mt-1.5 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin RT</SelectItem>
                <SelectItem value="bendahara">Bendahara</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            className="rounded-xl"
            disabled={busy || !email || password.length < 8 || !nama}
            onClick={() => {
              if (!nama.trim()) {
                toast.error("Nama wajib diisi");
                return;
              }
              if (!email.trim()) {
                toast.error("Email wajib diisi");
                return;
              }
              if (password.length < 8) {
                toast.error("Password minimal 8 karakter");
                return;
              }
              onSubmit({ email, password, nama, blok_rumah: blok, role });
            }}
          >
            {busy ? "Membuat…" : "Buat Akun"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RoleDialog({
  target,
  onOpenChange,
  onConfirm,
  busy,
}: {
  target: UserRow | null;
  onOpenChange: (v: boolean) => void;
  onConfirm: (r: AppRole) => void;
  busy: boolean;
}) {
  const [role, setRole] = useState<AppRole>("warga");
  useEffect(() => {
    if (target) setRole(target.primary_role);
  }, [target]);
  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Ubah Role — {target?.nama}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Role saat ini:{" "}
          <Badge variant="secondary" className="ml-1 rounded-md uppercase text-[10px]">
            {target?.primary_role}
          </Badge>
        </p>
        <div>
          <Label>Role Baru</Label>
          <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
            <SelectTrigger className="mt-1.5 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="superadmin">Superadmin</SelectItem>
              <SelectItem value="admin">Admin RT</SelectItem>
              <SelectItem value="bendahara">Bendahara</SelectItem>
              <SelectItem value="warga">Warga</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            className="rounded-xl"
            disabled={busy}
            onClick={() => {
              if (role === target?.primary_role) {
                toast.error("Role baru sama dengan role saat ini");
                return;
              }
              onConfirm(role);
            }}
          >
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({
  target,
  onOpenChange,
  onConfirm,
  busy,
}: {
  target: UserRow | null;
  onOpenChange: (v: boolean) => void;
  onConfirm: (pw: string) => void;
  busy: boolean;
}) {
  const [pw, setPw] = useState("");
  useEffect(() => {
    if (target) setPw("");
  }, [target]);
  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Reset Password — {target?.nama}</DialogTitle>
        </DialogHeader>
        <div>
          <Label>Password Baru (min. 8 karakter)</Label>
          <Input
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            className="mt-1.5 rounded-xl"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            className="rounded-xl"
            disabled={busy || pw.length < 8}
            onClick={() => {
              if (pw.length < 8) {
                toast.error("Password minimal 8 karakter");
                return;
              }
              onConfirm(pw);
            }}
          >
            Reset Password
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LogsTab() {
  type LogRow = {
    id: string;
    aksi: string;
    entitas: string | null;
    created_at: string;
    user_id: string | null;
    metadata: Record<string, unknown> | null;
  };
  type ProfileRow = { id: string; nama: string; roles: AppRole[] };
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [profiles, setProfiles] = useState<Map<string, { nama: string; role: string }>>(new Map());
  const [loading, setLoading] = useState(true);
  const [filterRole, setFilterRole] = useState<"all" | AppRole>("all");
  const [filterAction, setFilterAction] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  useEffect(() => {
    (async () => {
      const [{ data: logData }, { data: profs }, { data: roles }] = await Promise.all([
        supabase
          .from("activity_logs")
          .select("id,aksi,entitas,created_at,user_id,metadata")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase.from("profiles").select("id,nama"),
        supabase.from("user_roles").select("user_id,role"),
      ]);
      const roleMap = new Map<string, string>();
      (roles ?? []).forEach((r: { user_id: string; role: string }) => {
        const cur = roleMap.get(r.user_id);
        const ord = ["superadmin", "admin", "bendahara", "warga"];
        if (!cur || ord.indexOf(r.role) < ord.indexOf(cur)) roleMap.set(r.user_id, r.role);
      });
      const pMap = new Map<string, { nama: string; role: string }>();
      (profs ?? []).forEach((p: { id: string; nama: string }) => {
        pMap.set(p.id, { nama: p.nama, role: roleMap.get(p.id) ?? "warga" });
      });
      setProfiles(pMap);
      setLogs((logData ?? []) as LogRow[]);
      setLoading(false);
    })();
  }, []);

  const actionTypes = useMemo(() => Array.from(new Set(logs.map((l) => l.aksi))).sort(), [logs]);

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

  const filtered = useMemo(
    () =>
      logs.filter((l) => {
        if (filterRole !== "all") {
          const u = l.user_id ? profiles.get(l.user_id) : null;
          if (!u || u.role !== filterRole) return false;
        }
        if (filterAction !== "all" && l.aksi !== filterAction) return false;
        if (dateFrom) {
          const from = new Date(dateFrom);
          if (new Date(l.created_at) < from) return false;
        }
        if (dateTo) {
          const to = new Date(dateTo);
          to.setDate(to.getDate() + 1);
          if (new Date(l.created_at) >= to) return false;
        }
        return true;
      }),
    [logs, filterRole, filterAction, dateFrom, dateTo, profiles],
  );

  const exportLogs = () => {
    const rows = filtered.map((l) => {
      const u = l.user_id ? profiles.get(l.user_id) : null;
      return [
        new Date(l.created_at).toLocaleString("id-ID"),
        u?.nama ?? "—",
        u?.role ?? "—",
        labelFor(l.aksi),
      ];
    });
    exportCsv(
      `audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Waktu", "Pengguna", "Role", "Aksi"],
      rows,
    );
    toast.success("Audit log diunduh");
  };

  if (loading) return <TableSkeleton rows={8} cols={5} />;

  return (
    <Card className="p-6 rounded-2xl">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div>
          <h3 className="font-bold tracking-tight">Audit Trail</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {filtered.length} dari {logs.length} aktivitas
          </p>
        </div>
        <Button
          variant="outline"
          className="rounded-xl"
          onClick={exportLogs}
          disabled={filtered.length === 0}
        >
          <Download className="size-4 mr-1.5" />
          Export Log
        </Button>
      </div>

      <div className="flex items-center gap-2 flex-wrap mb-4">
        <div className="flex items-center gap-1.5">
          <Filter className="size-3.5 text-muted-foreground" />
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-xl h-8 text-xs w-36"
            placeholder="Dari"
          />
          <span className="text-xs text-muted-foreground">s/d</span>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-xl h-8 text-xs w-36"
            placeholder="Sampai"
          />
        </div>
        <Select value={filterRole} onValueChange={(v) => setFilterRole(v as typeof filterRole)}>
          <SelectTrigger className="w-32 rounded-xl h-8 text-xs">
            <SelectValue placeholder="Role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Role</SelectItem>
            <SelectItem value="superadmin">Superadmin</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="bendahara">Bendahara</SelectItem>
            <SelectItem value="warga">Warga</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterAction} onValueChange={setFilterAction}>
          <SelectTrigger className="w-40 rounded-xl h-8 text-xs">
            <SelectValue placeholder="Aksi" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Aksi</SelectItem>
            {actionTypes.map((a) => (
              <SelectItem key={a} value={a}>
                {a}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(filterRole !== "all" || filterAction !== "all" || dateFrom || dateTo) && (
          <Button
            variant="ghost"
            size="sm"
            className="rounded-lg text-xs h-8"
            onClick={() => {
              setFilterRole("all");
              setFilterAction("all");
              setDateFrom("");
              setDateTo("");
            }}
          >
            Reset
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="Tidak ada log"
          description="Tidak ada aktivitas yang sesuai filter."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b">
              <tr>
                <th className="py-2 px-2">Waktu</th>
                <th>Pengguna</th>
                <th>Role</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((l) => {
                const u = l.user_id ? profiles.get(l.user_id) : null;
                return (
                  <tr key={l.id} className="hover:bg-secondary/30">
                    <td className="py-2 px-2 text-muted-foreground text-xs whitespace-nowrap">
                      {waktuRelatif(l.created_at)}
                    </td>
                    <td className="font-medium text-xs">{u?.nama ?? "—"}</td>
                    <td>
                      <Badge variant="secondary" className="rounded-md uppercase text-[10px]">
                        {u?.role ?? "—"}
                      </Badge>
                    </td>
                    <td className="text-xs">{labelFor(l.aksi)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
