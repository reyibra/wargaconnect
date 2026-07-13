import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { useCallback, useEffect, useMemo, useState, Suspense } from "react";
import { supabase } from "@/integrations/supabase/client";
import { adminDeleteUser } from "@/lib/admin-users.functions";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { RequireRole } from "@/components/require-role";
import { AppShell, type NavItem } from "@/components/app-shell";
import { rupiah, tanggalSingkat, waktuRelatif, exportCsv } from "@/lib/format";
import { useComplaintThread } from "@/hooks/use-complaint-thread";
import {
  LayoutDashboard,
  Users,
  Receipt,
  Wallet,
  Megaphone,
  MessageSquareWarning,
  Settings,
  CheckCircle2,
  Clock,
  TrendingUp,
  TrendingDown,
  Plus,
  Loader2,
  Eye,
  X,
  Send,
  MessageCircle,
  UserCheck,
  Trash2,
  Phone,
  Mail,
  Home as HomeIcon,
  Calendar,
  Briefcase,
  Pencil,
  AlertTriangle,
  FileBarChart,
  Download,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { AdminExpenseApprovalSection } from "@/components/expense-approvals";
import { StatCardsSkeleton, ChartSkeleton, CardListSkeleton } from "@/components/loading-skeletons";
import { EmptyState } from "@/components/empty-state";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin RT — WargaConnect" },
      {
        name: "description",
        content: "Dashboard pengurus RT untuk verifikasi pembayaran, pengumuman, dan keluhan.",
      },
    ],
  }),
  component: () => (
    <RequireRole allow={["admin", "superadmin"]}>
      <AdminApp />
    </RequireRole>
  ),
  errorComponent: ({ error, reset }) => (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <div className="size-14 rounded-2xl bg-destructive/10 text-destructive mx-auto flex items-center justify-center mb-4">
          <AlertTriangle className="size-6" />
        </div>
        <h2 className="text-lg font-semibold">Gagal memuat halaman Admin</h2>
        <p className="text-sm text-muted-foreground mt-1">{error.message}</p>
        <Button className="mt-4 rounded-xl" onClick={reset}>
          Coba Lagi
        </Button>
      </div>
    </div>
  ),
});

type Section =
  | "dashboard"
  | "persetujuan"
  | "pengeluaran"
  | "tagihan"
  | "warga"
  | "pengumuman"
  | "keluhan"
  | "pengaturan"
  | "laporan";

const PAGE = 20;

function Pager({
  page,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  if (total <= pageSize) return null;
  const pageCount = Math.ceil(total / pageSize);
  return (
    <div className="flex items-center justify-between gap-2 pt-1">
      <p className="text-xs text-muted-foreground">
        Halaman {page + 1} dari {pageCount} • {total} data
      </p>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          className="rounded-xl"
          disabled={page <= 0}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft className="size-3.5" />
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="rounded-xl"
          disabled={page + 1 >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}

function AdminApp() {
  const { profile } = useAuth();
  const [section, setSection] = useState<Section>("dashboard");
  const [pendingKeluhan, setPendingKeluhan] = useState(0);
  const [pendingApproval, setPendingApproval] = useState(0);
  const [pendingExpense, setPendingExpense] = useState(0);

  useEffect(() => {
    const load = async () => {
      const [{ count: keluhanCount }, { count: approvalCount }, { count: expenseCount }] =
        await Promise.all([
          supabase
            .from("complaints")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending"),
          supabase
            .from("bills")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending_approval"),
          supabase
            .from("expense_requests")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending"),
        ]);
      setPendingKeluhan(keluhanCount ?? 0);
      setPendingApproval(approvalCount ?? 0);
      setPendingExpense(expenseCount ?? 0);
    };
    void load();
    const ch = supabase
      .channel("admin-badges")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "complaints" },
        () => void load(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "complaint_replies" },
        () => void load(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "bills" }, () => void load())
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expense_requests" },
        () => void load(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, []);

  const nav: NavItem[] = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "persetujuan", label: "Persetujuan Warga", icon: UserCheck },
    { key: "pengeluaran", label: "Persetujuan Pengeluaran", icon: Wallet, badge: pendingExpense },
    { key: "tagihan", label: "Persetujuan Tagihan", icon: Receipt, badge: pendingApproval },
    { key: "warga", label: "Data Warga", icon: Users },
    { key: "pengumuman", label: "Pengumuman", icon: Megaphone },
    { key: "keluhan", label: "Keluhan", icon: MessageSquareWarning, badge: pendingKeluhan },
    { key: "laporan", label: "Laporan Keuangan", icon: FileBarChart },
    { key: "pengaturan", label: "Pengaturan", icon: Settings },
  ];

  return (
    <AppShell
      role="admin"
      roleLabel="Admin RT"
      accentColor="bg-primary"
      nav={nav}
      activeKey={section}
      onNavChange={(k) => setSection(k as Section)}
    >
      {section === "dashboard" && <DashboardSection />}
      {section === "persetujuan" && <PersetujuanSection />}
      {section === "pengeluaran" && <AdminExpenseApprovalSection />}
      {section === "tagihan" && <TagihanApprovalSection />}
      {section === "warga" && <WargaSection />}
      {section === "pengumuman" && <PengumumanSection />}
      {section === "keluhan" && <KeluhanSection />}
      {section === "laporan" && <LaporanAdminSection />}
      {section === "pengaturan" && <PengaturanSection />}
    </AppShell>
  );
}

// ============== DASHBOARD ==============
function DashboardSection() {
  const [stats, setStats] = useState({ warga: 0, pendingPayments: 0, kasTotal: 0, lunasMonth: 0 });
  const [chartData, setChartData] = useState<{ label: string; masuk: number; keluar: number }[]>(
    [],
  );
  const [recentActivity, setRecentActivity] = useState<
    { judul: string; isi: string; waktu: string }[]
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [
        { count: warga },
        { data: pending },
        { data: txs },
        { data: thisMonth },
        { data: anns },
      ] = await Promise.all([
        supabase.from("user_roles").select("*", { count: "exact", head: true }).eq("role", "warga"),
        supabase.from("payments").select("id").eq("status", "pending"),
        supabase.from("finance_transactions").select("tipe,nominal,tanggal").order("tanggal"),
        supabase
          .from("payments")
          .select("id")
          .eq("status", "lunas")
          .gte(
            "verified_at",
            new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString(),
          ),
        supabase
          .from("announcements")
          .select("judul,isi,created_at")
          .order("created_at", { ascending: false })
          .limit(5),
      ]);
      const kasTotal = (txs ?? []).reduce(
        (s: number, t: { tipe: string; nominal: number }) =>
          s + (t.tipe === "masuk" ? Number(t.nominal) : -Number(t.nominal)),
        0,
      );
      const monthMap = new Map<string, { masuk: number; keluar: number }>();
      (txs ?? []).forEach((t: { tipe: string; nominal: number; tanggal: string }) => {
        const d = new Date(t.tanggal);
        const k = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
        const cur = monthMap.get(k) ?? { masuk: 0, keluar: 0 };
        if (t.tipe === "masuk") cur.masuk += Number(t.nominal);
        else cur.keluar += Number(t.nominal);
        monthMap.set(k, cur);
      });
      const arr = Array.from(monthMap.entries())
        .slice(-6)
        .map(([k, v]) => {
          const [y, m] = k.split("-").map(Number);
          return { label: new Date(y, m, 1).toLocaleString("id-ID", { month: "short" }), ...v };
        });
      setStats({
        warga: warga ?? 0,
        pendingPayments: pending?.length ?? 0,
        kasTotal,
        lunasMonth: thisMonth?.length ?? 0,
      });
      setChartData(arr);
      setRecentActivity(
        (anns ?? []).map((a: { judul: string; isi: string; created_at: string }) => ({
          judul: a.judul,
          isi: a.isi,
          waktu: waktuRelatif(a.created_at),
        })),
      );
      setLoading(false);
    })();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <StatCardsSkeleton />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ChartSkeleton height="h-64" />
          <CardListSkeleton count={3} />
        </div>
      </div>
    );
  }

  const cards = [
    {
      label: "Saldo Kas",
      value: rupiah(stats.kasTotal),
      icon: Wallet,
      color: "text-success",
      bg: "bg-success/10",
    },
    { label: "Total Warga", value: stats.warga, icon: Users, color: "text-info", bg: "bg-info/10" },
    {
      label: "Lunas Bulan Ini",
      value: stats.lunasMonth,
      icon: CheckCircle2,
      color: "text-primary",
      bg: "bg-primary/10",
    },
    {
      label: "Menunggu Verifikasi",
      value: stats.pendingPayments,
      icon: Clock,
      color: "text-warning-foreground",
      bg: "bg-warning/15",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <Card key={c.label} className="p-5 rounded-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">
                  {c.label}
                </p>
                <p className="text-2xl font-extrabold mt-2 tracking-tight">{c.value}</p>
              </div>
              <div
                className={`size-10 rounded-xl ${c.bg} ${c.color} flex items-center justify-center`}
              >
                <c.icon className="size-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-6 rounded-2xl lg:col-span-2">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-bold tracking-tight">Cashflow 6 Bulan Terakhir</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Pemasukan vs Pengeluaran kas RT
              </p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="label" stroke="var(--color-muted-foreground)" fontSize={11} />
                <YAxis
                  stroke="var(--color-muted-foreground)"
                  fontSize={11}
                  tickFormatter={(v) => `${(v / 1000000).toFixed(1)}jt`}
                />
                <Tooltip
                  formatter={(v: number) => rupiah(v)}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--color-border)",
                    background: "var(--color-card)",
                  }}
                />
                <Bar dataKey="masuk" fill="oklch(0.68 0.15 155)" radius={[8, 8, 0, 0]} />
                <Bar dataKey="keluar" fill="oklch(0.62 0.22 25)" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6 rounded-2xl">
          <h3 className="font-bold tracking-tight mb-3">Pengumuman Terbaru</h3>
          <div className="space-y-3">
            {recentActivity.map((a, i) => (
              <div key={i} className="flex gap-3">
                <div className="size-8 rounded-lg bg-accent text-primary flex items-center justify-center shrink-0">
                  <Megaphone className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-tight line-clamp-1">{a.judul}</p>
                  <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{a.isi}</p>
                  <p className="text-[10px] text-muted-foreground mt-1">{a.waktu}</p>
                </div>
              </div>
            ))}
            {recentActivity.length === 0 && (
              <EmptyState
                icon={Megaphone}
                title="Belum ada aktivitas"
                description="Pengumuman terbaru akan muncul di sini."
              />
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ============== WARGA LIST ==============
function WargaSection() {
  return <WargaListInner />;
}

// ============== PENDING REGISTRATIONS ==============
function PersetujuanSection() {
  const { user } = useAuth();
  type P = {
    id: string;
    nama: string;
    blok_rumah: string | null;
    no_hp: string | null;
    created_at: string;
    status: string;
  };
  const [items, setItems] = useState<P[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectFor, setRejectFor] = useState<P | null>(null);
  const [reason, setReason] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("profiles")
      .select("id,nama,blok_rumah,no_hp,created_at,status")
      .eq("status", "pending_verification")
      .order("created_at", { ascending: false });
    setItems((data as P[]) ?? []);
    setLoading(false);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const approve = async (p: P) => {
    const { error } = await supabase
      .from("profiles")
      .update({
        status: "active",
        approved_at: new Date().toISOString(),
        approved_by: user?.id,
      })
      .eq("id", p.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await supabase.from("notifications").insert({
      user_id: p.id,
      judul: "Akun Anda telah disetujui",
      isi: "Selamat datang di WargaConnect! Akun Anda telah aktif. Silakan lengkapi profil dan mulai menggunakan aplikasi.",
      tipe: "success",
      link: "/lengkapi-profil",
    });
    toast.success(`${p.nama} disetujui`);
    void reload();
  };

  const reject = async () => {
    if (!rejectFor) return;
    const { error } = await supabase
      .from("profiles")
      .update({
        status: "rejected",
        rejected_reason: reason || "Pendaftaran tidak dapat disetujui",
      })
      .eq("id", rejectFor.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await supabase.from("notifications").insert({
      user_id: rejectFor.id,
      judul: "Pendaftaran ditolak",
      isi: reason || "Pendaftaran Anda tidak dapat disetujui.",
      tipe: "error",
    });
    toast.success("Pendaftaran ditolak");
    setRejectFor(null);
    setReason("");
    void reload();
  };

  return (
    <Card className="p-6 rounded-2xl">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-bold tracking-tight">Pendaftaran Menunggu Persetujuan</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Tinjau pendaftaran warga baru.</p>
        </div>
        <Badge variant="secondary" className="rounded-full">
          {items.length} menunggu
        </Badge>
      </div>
      {loading ? (
        <div className="py-10 text-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin inline mr-2" />
          Memuat…
        </div>
      ) : items.length === 0 ? (
        <div className="py-12 text-center">
          <UserCheck className="size-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm font-medium">Belum ada pendaftaran baru</p>
          <p className="text-xs text-muted-foreground mt-1">
            Permintaan registrasi akan muncul di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((p) => (
            <div
              key={p.id}
              className="flex items-center gap-3 p-3 rounded-xl border bg-card hover:bg-secondary/30 transition"
            >
              <div className="size-10 rounded-full bg-accent text-primary flex items-center justify-center font-bold">
                {p.nama.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm truncate">{p.nama}</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {p.blok_rumah ?? "—"} • {p.no_hp ?? "—"} • Daftar {waktuRelatif(p.created_at)}
                </p>
              </div>
              <Button size="sm" className="rounded-lg" onClick={() => approve(p)}>
                <CheckCircle2 className="size-4 mr-1" />
                Setujui
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg"
                onClick={() => setRejectFor(p)}
              >
                <X className="size-4 mr-1" />
                Tolak
              </Button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!rejectFor} onOpenChange={(o) => !o && setRejectFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tolak Pendaftaran</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Berikan alasan untuk {rejectFor?.nama}.</p>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Mis. data tidak valid, bukan warga RT ini, dsb."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectFor(null)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={reject}>
              Tolak Pendaftaran
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function WargaListInner() {
  type Row = {
    id: string;
    nama: string;
    blok_rumah: string | null;
    no_hp: string | null;
    role: string;
  };
  const [list, setList] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [deleteFor, setDeleteFor] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteFn = useServerFn(adminDeleteUser);

  const reload = async () => {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id,nama,blok_rumah,no_hp,status")
      .eq("status", "active");
    const { data: roles } = await supabase.from("user_roles").select("user_id,role");
    const roleMap = new Map<string, string>();
    (roles ?? []).forEach((r: { user_id: string; role: string }) => {
      const cur = roleMap.get(r.user_id);
      const ord = ["superadmin", "admin", "bendahara", "warga"];
      if (!cur || ord.indexOf(r.role) < ord.indexOf(cur)) roleMap.set(r.user_id, r.role);
    });
    setList(
      (profiles ?? [])
        .map(
          (p: { id: string; nama: string; blok_rumah: string | null; no_hp: string | null }) => ({
            ...p,
            role: roleMap.get(p.id) ?? "warga",
          }),
        )
        .filter((p) => p.role !== "superadmin"),
    );
  };
  useEffect(() => {
    void reload();
  }, []);

  const doDelete = async () => {
    if (!deleteFor) return;
    setDeleting(true);
    try {
      await deleteFn({ data: { userId: deleteFor.id } });
      toast.success(`${deleteFor.nama} dihapus`);
      setDeleteFor(null);
      await reload();
    } catch (e) {
      toast.error("Gagal menghapus", { description: (e as Error).message });
    } finally {
      setDeleting(false);
    }
  };

  const filtered = list.filter(
    (x) =>
      x.nama.toLowerCase().includes(q.toLowerCase()) ||
      (x.blok_rumah ?? "").toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <Card className="p-6 rounded-2xl">
      <div className="flex items-center justify-between mb-4 gap-3">
        <Input
          placeholder="Cari warga atau blok…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-xs rounded-xl"
        />
        <p className="text-xs text-muted-foreground">{filtered.length} pengguna</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b">
            <tr>
              <th className="py-3 px-2">Nama</th>
              <th>Blok</th>
              <th>No. HP</th>
              <th>Peran</th>
              <th className="text-right pr-2">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-secondary/40">
                <td
                  className="py-3 px-2 font-medium cursor-pointer"
                  onClick={() => setDetailId(p.id)}
                >
                  {p.nama}
                </td>
                <td>{p.blok_rumah || "—"}</td>
                <td className="text-muted-foreground">{p.no_hp || "—"}</td>
                <td>
                  <Badge variant="secondary" className="rounded-md uppercase text-[10px]">
                    {p.role}
                  </Badge>
                </td>
                <td className="text-right pr-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="rounded-lg"
                    onClick={() => setDetailId(p.id)}
                  >
                    <Eye className="size-3.5" />
                  </Button>
                  {p.role === "warga" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-lg text-destructive hover:text-destructive"
                      onClick={() => setDeleteFor(p)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ResidentDetailDialog userId={detailId} onOpenChange={(o) => !o && setDetailId(null)} />
      <AlertDialog open={!!deleteFor} onOpenChange={(o) => !o && setDeleteFor(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus warga?</AlertDialogTitle>
            <AlertDialogDescription>
              Yakin ingin menghapus <b>{deleteFor?.nama}</b> dari data resident? Tindakan ini akan
              menghapus akun beserta seluruh data terkait dan tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={doDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Menghapus…" : "Ya, hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function ResidentDetailDialog({
  userId,
  onOpenChange,
}: {
  userId: string | null;
  onOpenChange: (v: boolean) => void;
}) {
  type Detail = {
    id: string;
    nama: string;
    blok_rumah: string | null;
    no_hp: string | null;
    avatar_url: string | null;
    status: string | null;
    jenis_kelamin: string | null;
    tanggal_lahir: string | null;
    alamat_lengkap: string | null;
    status_tinggal: string | null;
    pekerjaan: string | null;
    emergency_contact: string | null;
    ktp_url: string | null;
    created_at: string;
  };
  const [profile, setProfile] = useState<Detail | null>(null);
  const [payments, setPayments] = useState<
    {
      id: string;
      nominal: number;
      status: string;
      created_at: string;
      bills: { judul: string | null } | null;
    }[]
  >([]);
  const [complaints, setComplaints] = useState<
    { id: string; judul: string; status: string; created_at: string }[]
  >([]);
  const [ktpSigned, setKtpSigned] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      return;
    }
    (async () => {
      const [{ data: p }, { data: pays }, { data: comps }] = await Promise.all([
        supabase
          .from("profiles")
          .select(
            "id,nama,blok_rumah,no_hp,avatar_url,status,jenis_kelamin,tanggal_lahir,alamat_lengkap,status_tinggal,pekerjaan,emergency_contact,ktp_url,created_at",
          )
          .eq("id", userId)
          .maybeSingle(),
        supabase
          .from("payments")
          .select("id,nominal,status,created_at, bills(judul)")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(10),
        supabase
          .from("complaints")
          .select("id,judul,status,created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      setProfile(p as Detail | null);
      setPayments((pays as unknown as typeof payments) ?? []);
      setComplaints((comps as typeof complaints) ?? []);
      if (p?.ktp_url) {
        const { data: s } = await supabase.storage.from("ktp").createSignedUrl(p.ktp_url, 600);
        setKtpSigned(s?.signedUrl ?? null);
      } else setKtpSigned(null);
    })();
  }, [userId]);

  return (
    <Dialog open={!!userId} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Detail Warga</DialogTitle>
        </DialogHeader>
        {!profile ? (
          <p className="text-sm text-muted-foreground py-10 text-center">Memuat…</p>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start gap-4">
              <div className="size-16 rounded-2xl bg-accent text-accent-foreground flex items-center justify-center text-2xl font-bold overflow-hidden">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.nama}
                    className="size-full object-cover"
                  />
                ) : (
                  profile.nama.charAt(0)
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-lg">{profile.nama}</p>
                <p className="text-xs text-muted-foreground">
                  Terdaftar {tanggalSingkat(profile.created_at)}
                </p>
                <Badge variant="secondary" className="rounded-md mt-2 uppercase text-[10px]">
                  {profile.status ?? "active"}
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Info icon={HomeIcon} label="Blok rumah" value={profile.blok_rumah} />
              <Info icon={Phone} label="No. HP" value={profile.no_hp} />
              <Info
                icon={Calendar}
                label="Tanggal lahir"
                value={profile.tanggal_lahir ? tanggalSingkat(profile.tanggal_lahir) : null}
              />
              <Info icon={Users} label="Jenis kelamin" value={profile.jenis_kelamin} />
              <Info icon={Briefcase} label="Pekerjaan" value={profile.pekerjaan} />
              <Info icon={UserCheck} label="Status tinggal" value={profile.status_tinggal} />
              <Info icon={Mail} label="Kontak darurat" value={profile.emergency_contact} />
              <Info icon={HomeIcon} label="Alamat lengkap" value={profile.alamat_lengkap} />
            </div>
            {ktpSigned && (
              <div>
                <p className="text-xs font-bold uppercase text-muted-foreground tracking-wider mb-2">
                  Foto KTP
                </p>
                <img src={ktpSigned} alt="KTP" className="rounded-xl w-full border" />
              </div>
            )}
            <div>
              <p className="text-xs font-bold uppercase text-muted-foreground tracking-wider mb-2">
                Histori Pembayaran (10 terbaru)
              </p>
              <div className="space-y-1.5">
                {payments.length === 0 && (
                  <p className="text-xs text-muted-foreground">Belum ada pembayaran.</p>
                )}
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between text-sm border rounded-lg px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{p.bills?.judul ?? "—"}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {tanggalSingkat(p.created_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{rupiah(Number(p.nominal))}</p>
                      <Badge
                        className={`rounded-md text-[10px] uppercase ${p.status === "lunas" ? "bg-success/15 text-success" : p.status === "ditolak" ? "bg-destructive/10 text-destructive" : "bg-warning/15 text-warning-foreground"}`}
                      >
                        {p.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-muted-foreground tracking-wider mb-2">
                Histori Keluhan (10 terbaru)
              </p>
              <div className="space-y-1.5">
                {complaints.length === 0 && (
                  <p className="text-xs text-muted-foreground">Belum ada keluhan.</p>
                )}
                {complaints.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between text-sm border rounded-lg px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{c.judul}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {tanggalSingkat(c.created_at)}
                      </p>
                    </div>
                    <Badge variant="secondary" className="rounded-md text-[10px] uppercase">
                      {c.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Info({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Users;
  label: string;
  value: string | null;
}) {
  return (
    <div className="flex items-start gap-2 border rounded-xl p-3">
      <Icon className="size-4 text-muted-foreground mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
          {label}
        </p>
        <p className="text-sm font-medium truncate">{value || "—"}</p>
      </div>
    </div>
  );
}

// ============== PENGUMUMAN ==============
function PengumumanSection() {
  const { user } = useAuth();
  const [list, setList] = useState<
    {
      id: string;
      judul: string;
      isi: string;
      kategori: string;
      pinned: boolean;
      created_at: string;
    }[]
  >([]);
  const [open, setOpen] = useState(false);
  const [editFor, setEditFor] = useState<{
    id: string;
    judul: string;
    isi: string;
    kategori: string;
  } | null>(null);
  const [judul, setJudul] = useState("");
  const [isi, setIsi] = useState("");
  const [kategori, setKategori] = useState("umum");
  const reload = useCallback(async () => {
    const { data } = await supabase
      .from("announcements")
      .select("id,judul,isi,kategori,pinned,created_at")
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false });
    setList((data ?? []) as typeof list);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const openNew = () => {
    setEditFor(null);
    setJudul("");
    setIsi("");
    setKategori("umum");
    setOpen(true);
  };
  const openEdit = (a: (typeof list)[0]) => {
    setEditFor(a);
    setJudul(a.judul);
    setIsi(a.isi);
    setKategori(a.kategori);
    setOpen(true);
  };

  const submit = async () => {
    if (!judul.trim() || !isi.trim()) {
      toast.error("Judul dan isi pengumuman wajib diisi");
      return;
    }
    if (editFor) {
      // Update existing
      const { error } = await supabase
        .from("announcements")
        .update({
          judul,
          isi,
          kategori: kategori as "umum" | "kegiatan" | "darurat" | "maintenance" | "keuangan",
        })
        .eq("id", editFor.id);
      if (error) {
        toast.error(error.message);
        return;
      }

      // Notifikasi ke semua warga
      const { data: wargaRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "warga");
      if (wargaRoles?.length) {
        await supabase.from("notifications").insert(
          (wargaRoles as { user_id: string }[]).map((w) => ({
            user_id: w.user_id,
            judul: "Pengumuman Diperbarui",
            isi: `"${judul}" telah diperbarui oleh pengurus.`,
            tipe: "info",
            link: "/warga",
          })),
        );
      }
      await supabase.from("activity_logs").insert({
        user_id: user?.id,
        aksi: "update_announcement",
        entitas: "announcements",
        metadata: { announcement_id: editFor.id, judul },
      });
      toast.success("Pengumuman diperbarui & warga diberitahu");
    } else {
      // Create new
      const { error } = await supabase.from("announcements").insert({
        judul,
        isi,
        kategori: kategori as "umum" | "kegiatan" | "darurat" | "maintenance" | "keuangan",
        created_by: user?.id,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      await supabase.from("activity_logs").insert({
        user_id: user?.id,
        aksi: "create_announcement",
        entitas: "announcements",
        metadata: { judul },
      });
      toast.success("Pengumuman dipublikasikan");
    }
    setOpen(false);
    setJudul("");
    setIsi("");
    setEditFor(null);
    void reload();
  };
  const remove = async (id: string) => {
    if (!confirm("Hapus pengumuman ini?")) return;
    await supabase.from("announcements").delete().eq("id", id);
    void reload();
  };
  return (
    <Card className="p-6 rounded-2xl">
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs text-muted-foreground">{list.length} pengumuman</p>
        <Dialog
          open={open}
          onOpenChange={(o) => {
            if (!o) {
              setEditFor(null);
              setJudul("");
              setIsi("");
            }
            setOpen(o);
          }}
        >
          <DialogTrigger asChild>
            <Button className="rounded-xl" onClick={openNew}>
              <Plus className="size-4 mr-1" />
              Pengumuman Baru
            </Button>
          </DialogTrigger>
          <DialogContent className="rounded-2xl">
            <DialogHeader>
              <DialogTitle>{editFor ? "Edit Pengumuman" : "Pengumuman Baru"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Judul</Label>
                <Input
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  className="mt-1.5 rounded-xl"
                />
              </div>
              <div>
                <Label>Kategori</Label>
                <Select value={kategori} onValueChange={setKategori}>
                  <SelectTrigger className="mt-1.5 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["umum", "kegiatan", "darurat", "maintenance", "keuangan"].map((k) => (
                      <SelectItem key={k} value={k}>
                        {k}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Isi</Label>
                <Textarea
                  value={isi}
                  onChange={(e) => setIsi(e.target.value)}
                  className="mt-1.5 rounded-xl"
                  rows={6}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" className="rounded-xl" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button disabled={!judul || !isi} onClick={submit} className="rounded-xl">
                {editFor ? "Simpan Perubahan" : "Publikasikan"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <div className="space-y-3">
        {list.length === 0 && (
          <EmptyState
            icon={Megaphone}
            title="Belum ada pengumuman"
            description='Klik "Pengumuman Baru" untuk membuat pengumuman pertama.'
          />
        )}
        {list.map((a) => (
          <div key={a.id} className="border rounded-xl p-4 flex items-start gap-3">
            <div className="size-9 rounded-lg bg-accent text-primary flex items-center justify-center">
              <Megaphone className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="rounded-md text-[10px] uppercase">
                  {a.kategori}
                </Badge>
                {a.pinned && <Badge className="rounded-md text-[10px]">Disematkan</Badge>}
                <span className="text-[10px] text-muted-foreground">
                  {waktuRelatif(a.created_at)}
                </span>
              </div>
              <p className="font-semibold mt-1">{a.judul}</p>
              <p className="text-sm text-muted-foreground line-clamp-2">{a.isi}</p>
            </div>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="rounded-lg"
                onClick={() => openEdit(a)}
              >
                <Pencil className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="rounded-lg"
                onClick={() => remove(a.id)}
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ============== KELUHAN ==============
function KeluhanSection() {
  type C = {
    id: string;
    judul: string;
    kategori: string;
    deskripsi: string;
    status: string;
    created_at: string;
    user_id: string;
    profiles: { nama: string | null; blok_rumah: string | null } | null;
  };
  const [list, setList] = useState<C[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState<string>("pending");
  const [page, setPage] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const reload = async () => {
    const from = page * PAGE,
      to = from + PAGE - 1;
    // Hitungan penuh per tab (akurat terhadap seluruh dataset, bukan halaman terlihat).
    const [{ count: pc }, { count: tc }] = await Promise.all([
      supabase
        .from("complaints")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      supabase.from("complaints").select("id", { count: "exact", head: true }),
    ]);
    setPendingCount(pc ?? 0);
    setTotalCount(tc ?? 0);
    // ponytail: split into plain queries to avoid embedded join RLS issues
    const query = supabase
      .from("complaints")
      .select("id,judul,kategori,deskripsi,status,created_at,user_id")
      .order("created_at", { ascending: false });
    const { data: complaints } = await (
      tab === "pending" ? query.eq("status", "pending") : query
    ).range(from, to);
    // Ambil hanya profiles yang direferensikan halaman ini (filter selektif, bukan fetch-all).
    const userIds = Array.from(
      new Set((complaints ?? []).map((c: { user_id: string }) => c.user_id)),
    );
    const { data: profs } = userIds.length
      ? await supabase.from("profiles").select("id,nama,blok_rumah").in("id", userIds)
      : { data: [] };
    const profMap = new Map(
      (profs ?? []).map((p: { id: string; nama: string; blok_rumah: string | null }) => [p.id, p]),
    );
    const merged = (complaints ?? []).map(
      (c: {
        id: string;
        judul: string;
        kategori: string;
        deskripsi: string;
        status: string;
        created_at: string;
        user_id: string;
      }) => ({
        ...c,
        profiles: profMap.get(c.user_id) ?? null,
      }),
    ) as C[];
    setList(merged);
  };
  useEffect(() => {
    void reload();
    const ch = supabase
      .channel("admin-complaints")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "complaints" },
        () => void reload(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "complaint_replies" },
        () => void reload(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page]);
  const setStatus = async (
    id: string,
    status: "pending" | "processing" | "completed" | "rejected",
  ) => {
    const target = list.find((c) => c.id === id);
    const { error } = await supabase.from("complaints").update({ status }).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    if (target) {
      const map: Record<string, { judul: string; isi: string }> = {
        pending: {
          judul: "Konfirmasi Keluhan: Menunggu",
          isi: `Keluhan "${target.judul}" kembali dalam antrian menunggu penanganan pengurus.`,
        },
        processing: {
          judul: "Konfirmasi Keluhan: Sedang Diproses",
          isi: `Keluhan "${target.judul}" sedang dalam proses penanganan oleh pengurus. Kami akan segera menindaklanjuti.`,
        },
        completed: {
          judul: "Konfirmasi Keluhan: Selesai",
          isi: `Keluhan "${target.judul}" telah selesai ditangani. Terima kasih atas laporannya.`,
        },
        rejected: {
          judul: "Konfirmasi Keluhan: Ditolak",
          isi: `Keluhan "${target.judul}" ditolak oleh pengurus. Silakan hubungi pengurus untuk informasi lebih lanjut.`,
        },
      };
      const notif = map[status];
      await supabase.from("notifications").insert({
        user_id: target.user_id,
        judul: notif.judul,
        isi: notif.isi,
        tipe: status === "completed" ? "success" : status === "rejected" ? "warning" : "info",
        link: "/warga",
      });
    }
    toast.success("Status diperbarui");
    void reload();
  };
  return (
    <div className="space-y-3">
      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v);
          setPage(0);
        }}
      >
        <TabsList className="rounded-xl">
          <TabsTrigger value="pending" className="rounded-lg">
            Menunggu ({pendingCount})
          </TabsTrigger>
          <TabsTrigger value="all" className="rounded-lg">
            Semua ({totalCount})
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {list.map((c) => (
        <Card key={c.id} className="p-5 rounded-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="rounded-md text-[10px] uppercase">
                  {c.kategori}
                </Badge>
                <Badge
                  className={`rounded-md text-[10px] uppercase ${c.status === "completed" ? "bg-success/15 text-success" : c.status === "processing" ? "bg-info/15 text-info" : c.status === "rejected" ? "bg-destructive/10 text-destructive" : "bg-warning/15 text-warning-foreground"}`}
                >
                  {c.status === "processing"
                    ? "PROSES"
                    : c.status === "completed"
                      ? "SELESAI"
                      : c.status === "rejected"
                        ? "TOLAK"
                        : "MENUNGGU"}
                </Badge>
                <span className="text-[10px] text-muted-foreground">
                  {waktuRelatif(c.created_at)}
                </span>
              </div>
              <p className="font-semibold mt-2">{c.judul}</p>
              <p className="text-sm text-muted-foreground mt-1">{c.deskripsi}</p>
              <p className="text-xs text-muted-foreground mt-2">
                Dilaporkan oleh <b>{c.profiles?.nama}</b> • {c.profiles?.blok_rumah}
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg text-xs"
                onClick={() => setOpenId(c.id)}
              >
                <MessageCircle className="size-3.5 mr-1" />
                Balas
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg text-xs"
                onClick={() => setStatus(c.id, "processing")}
              >
                Proses
              </Button>
              <Button
                size="sm"
                className="rounded-lg text-xs"
                onClick={() => setStatus(c.id, "completed")}
              >
                Selesai
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="rounded-lg text-xs"
                onClick={() => setStatus(c.id, "rejected")}
              >
                Tolak
              </Button>
            </div>
          </div>
          <ComplaintThread
            open={openId === c.id}
            onOpenChange={(o) => !o && setOpenId(null)}
            complaint={c}
          />
        </Card>
      ))}
      {list.length === 0 && (
        <EmptyState
          icon={MessageSquareWarning}
          title={tab === "pending" ? "Tidak ada keluhan menunggu" : "Belum ada keluhan"}
          description={
            tab === "pending"
              ? "Keluhan baru dari warga akan muncul di sini."
              : "Keluhan dari warga akan muncul di sini."
          }
        />
      )}
      <Pager
        page={page}
        total={tab === "pending" ? pendingCount : totalCount}
        pageSize={PAGE}
        onPage={setPage}
      />
    </div>
  );
}

function ComplaintThread({
  open,
  onOpenChange,
  complaint,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  complaint: {
    id: string;
    judul: string;
    user_id: string;
    profiles: { nama: string | null } | null;
  };
}) {
  const { user } = useAuth();
  const { replies, text, setText, busy, send } = useComplaintThread(complaint.id, {
    open,
    notifyTargets: "owner",
    ownerId: complaint.user_id,
    complaintTitle: complaint.judul,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-lg">
        <DialogHeader>
          <DialogTitle>Percakapan Keluhan</DialogTitle>
        </DialogHeader>
        <div className="rounded-xl bg-secondary/50 p-3 text-sm">
          <b>{complaint.judul}</b>
          <p className="text-xs text-muted-foreground mt-0.5">
            Pelapor: {complaint.profiles?.nama}
          </p>
        </div>
        <div className="max-h-72 overflow-y-auto space-y-2 py-2">
          {replies.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-6">
              Belum ada balasan. Mulai percakapan di bawah.
            </p>
          )}
          {replies.map((r) => {
            const mine = r.user_id === user?.id;
            return (
              <div key={r.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
                >
                  <p className="text-[10px] font-bold opacity-80 mb-0.5">{r.nama}</p>
                  <p className="leading-snug whitespace-pre-line">{r.isi}</p>
                  <p className="text-[10px] opacity-70 mt-1">{waktuRelatif(r.created_at)}</p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex gap-2">
          <Textarea
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Tulis balasan…"
            className="rounded-xl"
          />
          <Button onClick={send} disabled={busy || !text.trim()} className="rounded-xl self-end">
            <Send className="size-4" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ============== TAGIHAN APPROVAL ==============
function TagihanApprovalSection() {
  const { user } = useAuth();
  type BillItem = {
    id: string;
    judul: string;
    deskripsi: string | null;
    nominal: number;
    periode: string | null;
    due_date: string;
    status: string;
    created_at: string;
    created_by: string | null;
    target_user_id: string | null;
    rejection_reason: string | null;
  };
  const [items, setItems] = useState<BillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectFor, setRejectFor] = useState<BillItem | null>(null);
  const [reason, setReason] = useState("");
  const [tab, setTab] = useState<"pending" | "approved" | "all">("pending");
  const [page, setPage] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [approvedCount, setApprovedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const reload = async () => {
    setLoading(true);
    const from = page * PAGE,
      to = from + PAGE - 1;
    // Hitungan penuh per status (akurat terhadap seluruh dataset, bukan halaman terlihat).
    const [{ count: pc }, { count: ac }, { count: tc }] = await Promise.all([
      supabase
        .from("bills")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending_approval"),
      supabase.from("bills").select("id", { count: "exact", head: true }).eq("status", "approved"),
      supabase.from("bills").select("id", { count: "exact", head: true }),
    ]);
    setPendingCount(pc ?? 0);
    setApprovedCount(ac ?? 0);
    setTotalCount(tc ?? 0);
    const query = supabase
      .from("bills")
      .select(
        "id,judul,deskripsi,nominal,periode,due_date,status,created_at,created_by,target_user_id,rejection_reason",
      )
      .order("created_at", { ascending: false });
    const filtered =
      tab === "pending"
        ? query.eq("status", "pending_approval")
        : tab === "approved"
          ? query.eq("status", "approved")
          : query;
    const { data } = await filtered.range(from, to);
    setItems((data ?? []) as BillItem[]);
    setLoading(false);
  };
  useEffect(() => {
    void reload();
    const ch = supabase
      .channel("admin-bills-approval")
      .on("postgres_changes", { event: "*", schema: "public", table: "bills" }, () => void reload())
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page]);

  const approve = async (b: BillItem) => {
    const { error } = await supabase
      .from("bills")
      .update({
        status: "approved",
        approved_by: user?.id,
        approved_at: new Date().toISOString(),
      })
      .eq("id", b.id);
    if (error) {
      toast.error(error.message);
      return;
    }

    // Notifikasi tagihan baru — hanya ke penerima yang ditargetkan (R6)
    let recipientIds: string[] = [];
    if (b.target_user_id) {
      recipientIds = [b.target_user_id];
    } else {
      const { data: wargaRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "warga");
      recipientIds = ((wargaRoles ?? []) as { user_id: string }[]).map((w) => w.user_id);
    }
    if (recipientIds.length) {
      await supabase.from("notifications").insert(
        recipientIds.map((uid) => ({
          user_id: uid,
          judul: "Tagihan Baru Tersedia",
          isi: `${b.judul} — ${rupiah(Number(b.nominal))}. Jatuh tempo ${tanggalSingkat(b.due_date)}. Silakan bayar melalui menu Tagihan.`,
          tipe: "info",
          link: "/warga",
        })),
      );
    }
    // Log aktivitas
    await supabase.from("activity_logs").insert({
      user_id: user?.id,
      aksi: "approve_bill",
      entitas: "bills",
      metadata: { bill_id: b.id, judul: b.judul },
    });
    toast.success("Tagihan disetujui & warga telah diberitahu");
    void reload();
  };

  const reject = async () => {
    if (!rejectFor) return;
    const { error } = await supabase
      .from("bills")
      .update({
        status: "archived",
        rejection_reason: reason || "Ditolak oleh admin",
      })
      .eq("id", rejectFor.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await supabase.from("activity_logs").insert({
      user_id: user?.id,
      aksi: "reject_bill",
      entitas: "bills",
      metadata: { bill_id: rejectFor.id, reason: reason || "Ditolak oleh admin" },
    });
    toast.success("Tagihan ditolak");
    setRejectFor(null);
    setReason("");
    void reload();
  };

  const lainnyaCount = Math.max(totalCount - pendingCount - approvedCount, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 rounded-2xl bg-warning/10 border-warning/30">
          <div className="flex items-center gap-2 text-xs text-warning-foreground">
            <Clock className="size-3.5" />
            Menunggu Persetujuan
          </div>
          <p className="text-2xl font-extrabold mt-2">{pendingCount}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <CheckCircle2 className="size-3.5 text-success" />
            Disetujui
          </div>
          <p className="text-2xl font-extrabold mt-2 text-success">{approvedCount}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <X className="size-3.5 text-destructive" />
            Ditolak/Arsip
          </div>
          <p className="text-2xl font-extrabold mt-2 text-destructive">{lainnyaCount}</p>
        </Card>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as "pending" | "approved" | "all");
          setPage(0);
        }}
      >
        <TabsList className="rounded-xl">
          <TabsTrigger value="pending" className="rounded-lg">
            Menunggu ({pendingCount})
          </TabsTrigger>
          <TabsTrigger value="approved" className="rounded-lg">
            Disetujui ({approvedCount})
          </TabsTrigger>
          <TabsTrigger value="all" className="rounded-lg">
            Semua ({totalCount})
          </TabsTrigger>
        </TabsList>
        <TabsContent value="pending" className="space-y-3 mt-4">
          {loading && <p className="text-xs text-muted-foreground py-6 text-center">Memuat...</p>}
          {!loading && items.length === 0 && (
            <EmptyState
              icon={Receipt}
              title="Tidak ada tagihan menunggu"
              description="Tagihan baru dari bendahara akan muncul di sini."
            />
          )}
          {items.map((b) => (
            <Card key={b.id} className="p-5 rounded-2xl">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold">{b.judul}</p>
                    <Badge variant="secondary" className="rounded-md text-[10px]">
                      {b.periode ?? "—"}
                    </Badge>
                    <Badge className="rounded-md text-[10px] bg-warning/15 text-warning-foreground uppercase">
                      Menunggu
                    </Badge>
                  </div>
                  {b.deskripsi && (
                    <p className="text-xs text-muted-foreground mt-1">{b.deskripsi}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-1">
                    Jatuh tempo: <b>{tanggalSingkat(b.due_date)}</b>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-extrabold">{rupiah(Number(b.nominal))}</p>
                  <div className="flex gap-2 mt-2">
                    <Button
                      size="sm"
                      className="rounded-xl bg-success text-success-foreground hover:bg-success/90"
                      onClick={() => approve(b)}
                    >
                      <CheckCircle2 className="size-3.5 mr-1" />
                      Setujui
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl"
                      onClick={() => setRejectFor(b)}
                    >
                      <X className="size-3.5 mr-1" />
                      Tolak
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
          <Pager page={page} total={pendingCount} pageSize={PAGE} onPage={setPage} />
        </TabsContent>
        <TabsContent value="approved" className="space-y-3 mt-4">
          {items.length === 0 && (
            <EmptyState
              icon={CheckCircle2}
              title="Belum ada tagihan disetujui"
              description="Tagihan yang disetujui akan muncul di sini."
            />
          )}
          {items.map((b) => (
            <Card key={b.id} className="p-4 rounded-2xl flex items-center justify-between">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm">{b.judul}</p>
                <p className="text-xs text-muted-foreground">
                  {b.periode ?? "—"} • Jatuh tempo {tanggalSingkat(b.due_date)}
                </p>
              </div>
              <p className="text-base font-extrabold">{rupiah(Number(b.nominal))}</p>
            </Card>
          ))}
          <Pager page={page} total={approvedCount} pageSize={PAGE} onPage={setPage} />
        </TabsContent>
        <TabsContent value="all" className="space-y-3 mt-4">
          {items.length === 0 && (
            <EmptyState
              icon={Receipt}
              title="Belum ada tagihan"
              description="Semua tagihan akan muncul di sini."
            />
          )}
          {items.map((b) => (
            <Card key={b.id} className="p-4 rounded-2xl flex items-center justify-between">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm">{b.judul}</p>
                <p className="text-xs text-muted-foreground">{b.periode ?? "—"}</p>
              </div>
              <div className="flex items-center gap-3">
                <Badge
                  className={`rounded-md text-[10px] uppercase ${b.status === "approved" ? "bg-success/15 text-success" : b.status === "pending_approval" ? "bg-warning/15 text-warning-foreground" : "bg-secondary text-foreground/70"}`}
                >
                  {b.status === "approved"
                    ? "Disetujui"
                    : b.status === "pending_approval"
                      ? "Menunggu"
                      : b.status}
                </Badge>
                <p className="text-base font-extrabold">{rupiah(Number(b.nominal))}</p>
              </div>
            </Card>
          ))}
          <Pager page={page} total={totalCount} pageSize={PAGE} onPage={setPage} />
        </TabsContent>
      </Tabs>

      <Dialog open={!!rejectFor} onOpenChange={(o) => !o && setRejectFor(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Tolak Tagihan</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Berikan alasan penolakan untuk tagihan "<b>{rejectFor?.judul}</b>".
          </p>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Alasan penolakan..."
          />
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setRejectFor(null)}>
              Batal
            </Button>
            <Button variant="destructive" className="rounded-xl" onClick={reject}>
              Tolak Tagihan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ============== LAPORAN KEUANGAN (Admin) ==============
function LaporanAdminSection() {
  type Tx = {
    id: string;
    tipe: "masuk" | "keluar";
    kategori: string;
    nominal: number;
    tanggal: string;
    deskripsi: string | null;
  };
  const [txs, setTxs] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("finance_transactions")
        .select("id,tipe,kategori,nominal,tanggal,deskripsi")
        .order("tanggal", { ascending: false });
      setTxs((data ?? []) as Tx[]);
      setLoading(false);
    })();
  }, []);

  const byMonth = useMemo(() => {
    const map = new Map<string, { masuk: number; keluar: number; count: number }>();
    txs.forEach((t) => {
      const d = new Date(t.tanggal);
      const k = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
      const cur = map.get(k) ?? { masuk: 0, keluar: 0, count: 0 };
      if (t.tipe === "masuk") cur.masuk += Number(t.nominal);
      else cur.keluar += Number(t.nominal);
      cur.count += 1;
      map.set(k, cur);
    });
    return Array.from(map.entries())
      .sort()
      .reverse()
      .map(([k, v]) => {
        const [y, m] = k.split("-").map(Number);
        return {
          label: new Date(y, m, 1).toLocaleString("id-ID", { month: "long", year: "numeric" }),
          saldo: v.masuk - v.keluar,
          ...v,
        };
      });
  }, [txs]);

  const exportLaporan = () => {
    const rows = byMonth.map((b) => [b.label, b.count, b.masuk, b.keluar, b.saldo]);
    exportCsv(
      `laporan-keuangan-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Periode", "Jumlah Transaksi", "Total Masuk", "Total Keluar", "Saldo Akhir"],
      rows,
    );
    toast.success("Laporan Keuangan diunduh");
  };

  if (loading) return <StatCardsSkeleton count={3} />;

  const totalMasuk = txs
    .filter((t) => t.tipe === "masuk")
    .reduce((s, t) => s + Number(t.nominal), 0);
  const totalKeluar = txs
    .filter((t) => t.tipe === "keluar")
    .reduce((s, t) => s + Number(t.nominal), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <TrendingUp className="size-3.5 text-success" />
            Total Pemasukan
          </div>
          <p className="text-2xl font-extrabold mt-2 text-success">{rupiah(totalMasuk)}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <TrendingDown className="size-3.5 text-destructive" />
            Total Pengeluaran
          </div>
          <p className="text-2xl font-extrabold mt-2 text-destructive">{rupiah(totalKeluar)}</p>
        </Card>
        <Card className="p-5 rounded-2xl bg-primary text-primary-foreground">
          <div className="flex items-center gap-2 text-xs opacity-80">
            <Wallet className="size-3.5" />
            Saldo Kas
          </div>
          <p className="text-2xl font-extrabold mt-2">{rupiah(totalMasuk - totalKeluar)}</p>
        </Card>
      </div>

      <Card className="rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="font-bold">Laporan Keuangan Bulanan</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Ringkasan pemasukan dan pengeluaran per bulan.
            </p>
          </div>
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={exportLaporan}
            disabled={byMonth.length === 0}
          >
            <Download className="size-4 mr-1.5" />
            Export Laporan Keuangan
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/40">
              <tr>
                <th className="py-3 px-6">Periode</th>
                <th>Transaksi</th>
                <th>Pemasukan</th>
                <th>Pengeluaran</th>
                <th className="text-right pr-6">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {byMonth.map((b, i) => (
                <tr key={i} className="hover:bg-secondary/30">
                  <td className="py-3 px-6 font-medium whitespace-nowrap">{b.label}</td>
                  <td className="text-muted-foreground">{b.count} transaksi</td>
                  <td className="text-success font-semibold">{rupiah(b.masuk)}</td>
                  <td className="text-destructive font-semibold">{rupiah(b.keluar)}</td>
                  <td
                    className={`text-right pr-6 font-bold ${b.saldo >= 0 ? "text-foreground" : "text-destructive"}`}
                  >
                    {rupiah(b.saldo)}
                  </td>
                </tr>
              ))}
              {byMonth.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <EmptyState
                      icon={FileBarChart}
                      title="Belum ada laporan"
                      description="Laporan bulanan akan muncul setelah ada transaksi."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ============== PENGATURAN ==============
function PengaturanSection() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [namaRt, setNamaRt] = useState("");
  const [alamat, setAlamat] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankNo, setBankNo] = useState("");
  const [bankAn, setBankAn] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("settings")
        .select("value")
        .eq("key", "rt_info")
        .maybeSingle();
      if (data?.value) {
        const v = data.value as Record<string, unknown>;
        setNamaRt((v.nama as string) ?? "");
        setAlamat((v.alamat as string) ?? "");
        const rek = v.rekening as Record<string, string> | undefined;
        setBankName(rek?.bank ?? "");
        setBankNo(rek?.no ?? "");
        setBankAn(rek?.an ?? "");
      }
      setLoading(false);
    })();
  }, []);

  const save = async () => {
    if (!namaRt.trim()) {
      toast.error("Nama RT wajib diisi");
      return;
    }
    setSaving(true);
    const value = {
      nama: namaRt,
      alamat,
      rekening: { bank: bankName, no: bankNo, an: bankAn },
    };
    const { error } = await supabase.from("settings").upsert(
      {
        key: "rt_info",
        value,
        updated_by: user?.id,
      },
      { onConflict: "key" },
    );
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Pengaturan RT tersimpan");
  };

  if (loading)
    return (
      <Card className="p-6 rounded-2xl">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </Card>
    );

  return (
    <Card className="p-6 rounded-2xl">
      <h3 className="font-bold mb-1">Pengaturan RT</h3>
      <p className="text-xs text-muted-foreground mb-5">
        Konfigurasi informasi dasar RT yang tampil di seluruh aplikasi.
      </p>
      <div className="space-y-4 max-w-lg">
        <div>
          <Label>Nama RT</Label>
          <Input
            value={namaRt}
            onChange={(e) => setNamaRt(e.target.value)}
            placeholder="RT 05 / RW 12 — Perumahan Bumi Asri"
            className="mt-1.5 rounded-xl"
          />
        </div>
        <div>
          <Label>Alamat</Label>
          <Textarea
            value={alamat}
            onChange={(e) => setAlamat(e.target.value)}
            placeholder="Jl. Mawar Indah No. 1, Bandung"
            className="mt-1.5 rounded-xl"
            rows={2}
          />
        </div>
        <div className="border-t pt-4">
          <p className="text-xs font-bold uppercase text-muted-foreground tracking-wider mb-3">
            Rekening Kas RT
          </p>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Bank</Label>
              <Input
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="BCA"
                className="mt-1.5 rounded-xl"
              />
            </div>
            <div>
              <Label>No. Rekening</Label>
              <Input
                value={bankNo}
                onChange={(e) => setBankNo(e.target.value)}
                placeholder="1234567890"
                className="mt-1.5 rounded-xl"
              />
            </div>
            <div>
              <Label>A/N</Label>
              <Input
                value={bankAn}
                onChange={(e) => setBankAn(e.target.value)}
                placeholder="Kas RT 05"
                className="mt-1.5 rounded-xl"
              />
            </div>
          </div>
        </div>
        <Button className="rounded-xl" onClick={save} disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="size-3.5 animate-spin mr-1.5" />
              Menyimpan...
            </>
          ) : (
            "Simpan Pengaturan"
          )}
        </Button>
      </div>
    </Card>
  );
}
