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
import { useCallback, useEffect, useMemo, useState, Suspense, Fragment } from "react";
import { supabase } from "@/integrations/supabase/client";
import { adminDeleteUser, getRtStaffNames, getRtWargaList } from "@/lib/admin-users.functions";
import {
  adminListKK,
  adminAddKK,
  adminUpdateKK,
  adminDeleteKK,
  adminAddWargaNik,
  adminUpdateWargaNik,
  adminDeleteWargaNik,
  adminResetNikPassword,
  type KartuKeluargaItem,
  type DataWargaItem,
} from "@/lib/warga-kk.functions";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { RequireRole } from "@/components/require-role";
import { AppShell, type NavItem } from "@/components/app-shell";
import { rupiah, tanggalSingkat, waktuRelatif, exportCsv, formatDDMMYYYY } from "@/lib/format";
import { DatePickerDDMMYYYY } from "@/components/date-picker-ddmmyyyy";
import { useComplaintThread } from "@/hooks/use-complaint-thread";
import { printSuratPengantar } from "@/lib/printSurat";
import {
  LayoutDashboard,
  Users,
  Receipt,
  Wallet,
  ArrowDownLeft,
  Megaphone,
  MessageSquare,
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
  ChevronDown,
  Search,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  FileText,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { AdminExpenseApprovalSection } from "@/components/expense-approvals";
import { StatCardsSkeleton, ChartSkeleton, CardListSkeleton } from "@/components/loading-skeletons";
import { EmptyState } from "@/components/empty-state";
import { ClipboardList } from "lucide-react";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Ketua RT 008/001 — WargaConnect" },
      {
        name: "description",
        content:
          "Dashboard Ketua RT 008/001 untuk kelola KK, data warga, pembayaran, pengumuman, dan keluhan.",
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
        <h2 className="text-lg font-semibold">Gagal memuat halaman Ketua RT</h2>
        <p className="text-sm text-muted-foreground mt-1 mb-4">{(error as Error).message}</p>
        <Button onClick={reset} className="rounded-xl">
          Coba Lagi
        </Button>
      </div>
    </div>
  ),
});

type Section =
  | "layanan"
  | "warga"
  | "pemasukan"
  | "pengeluaran"
  | "laporan"
  | "pengaduan"
  | "pengaturan";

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
  const [section, setSection] = useState<Section>("layanan");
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
    { key: "layanan", label: "Layanan", icon: ClipboardList },
    { key: "warga", label: "Data Warga", icon: Users },
    { key: "pemasukan", label: "Pemasukan", icon: ArrowDownLeft },
    { key: "pengeluaran", label: "Pengeluaran", icon: ArrowUpRight, badge: pendingExpense },
    { key: "laporan", label: "Laporan Keuangan", icon: FileBarChart },
    { key: "pengaduan", label: "Pengaduan", icon: MessageSquareWarning, badge: pendingKeluhan },
    { key: "pengaturan", label: "Pengaturan RT", icon: Settings },
  ];

  return (
    <AppShell
      role="admin"
      roleLabel="Ketua RT 008/001"
      accentColor="bg-primary"
      nav={nav}
      activeKey={section}
      onNavChange={(k) => setSection(k as Section)}
    >
      {section === "layanan" && <LayananAdminSection />}
      {section === "warga" && <AdminWargaSection />}
      {section === "pemasukan" && <AdminPemasukanSection />}
      {section === "pengeluaran" && <AdminPengeluaranSection />}
      {section === "laporan" && <LaporanAdminSection />}
      {section === "pengaduan" && <KeluhanSection />}
      {section === "pengaturan" && <PengaturanSection />}
    </AppShell>
  );
}

// ============== DASHBOARD ==============
type AnnouncementItem = {
  id: string;
  judul: string;
  isi: string;
  kategori: string;
  created_at: string;
  attachment_url?: string | null;
  pinned?: boolean;
  tanggal_kegiatan?: string | null;
};

function DashboardSection() {
  const [stats, setStats] = useState({
    wargaActive: 0,
    wargaPending: 0,
    pendingPaymentsCount: 0,
    pendingPaymentsNominal: 0,
    kasTotal: 0,
    totalMasuk: 0,
    totalKeluar: 0,
    lunasMonthCount: 0,
    lunasMonthNominal: 0,
  });
  const [chartData, setChartData] = useState<{ label: string; masuk: number; keluar: number }[]>(
    [],
  );
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementItem | null>(null);
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [
        { data: activeProfiles },
        { count: wargaPendingCount },
        { data: pendingPays },
        { data: txs },
        { data: thisMonthPays },
        { data: anns },
      ] = await Promise.all([
        supabase.from("profiles").select("id").eq("status", "active"),
        supabase
          .from("profiles")
          .select("*", { count: "exact", head: true })
          .eq("status", "pending_verification"),
        supabase.from("payments").select("id, nominal").eq("status", "pending"),
        supabase.from("finance_transactions").select("tipe,nominal,tanggal").order("tanggal"),
        supabase
          .from("payments")
          .select("id, nominal")
          .eq("status", "lunas")
          .gte(
            "verified_at",
            new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString(),
          ),
        supabase
          .from("announcements")
          .select("id,judul,isi,kategori,created_at,attachment_url,pinned,tanggal_kegiatan")
          .order("pinned", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(10),
      ]);

      const { data: superRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "superadmin");
      const superIds = new Set((superRoles ?? []).map((s) => s.user_id));
      const wargaActiveCount = (activeProfiles ?? []).filter((p) => !superIds.has(p.id)).length;

      const totalMasuk = (txs ?? [])
        .filter((t) => t.tipe === "masuk")
        .reduce((s, t) => s + Number(t.nominal), 0);
      const totalKeluar = (txs ?? [])
        .filter((t) => t.tipe === "keluar")
        .reduce((s, t) => s + Number(t.nominal), 0);
      const kasTotal = totalMasuk - totalKeluar;

      const pendingPaymentsNominal = (pendingPays ?? []).reduce((s, p) => s + Number(p.nominal), 0);
      const lunasMonthNominal = (thisMonthPays ?? []).reduce((s, p) => s + Number(p.nominal), 0);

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
        wargaActive: wargaActiveCount ?? 0,
        wargaPending: wargaPendingCount ?? 0,
        pendingPaymentsCount: pendingPays?.length ?? 0,
        pendingPaymentsNominal,
        kasTotal,
        totalMasuk,
        totalKeluar,
        lunasMonthCount: thisMonthPays?.length ?? 0,
        lunasMonthNominal,
      });

      setChartData(arr);
      const formattedAnns = ((anns ?? []) as AnnouncementItem[]).map((item) => ({
        ...item,
        tanggal_kegiatan:
          item.tanggal_kegiatan || (item.created_at ? item.created_at.split("T")[0] : null),
      }));
      setAnnouncements(formattedAnns);
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (selectedAnnouncement?.attachment_url) {
      supabase.storage
        .from("pengumuman")
        .createSignedUrl(selectedAnnouncement.attachment_url, 600)
        .then(({ data }) => setAttachmentUrl(data?.signedUrl ?? null));
    } else {
      setAttachmentUrl(null);
    }
  }, [selectedAnnouncement]);

  if (loading) {
    return (
      <div className="space-y-6">
        <StatCardsSkeleton />
        <ChartSkeleton height="h-64" />
        <CardListSkeleton count={4} />
      </div>
    );
  }

  const categoryBadges: Record<string, { label: string; style: string }> = {
    umum: {
      label: "Umum",
      style: "bg-blue-500/10 text-blue-600 border-blue-200 dark:text-blue-400",
    },
    kegiatan: {
      label: "Kegiatan",
      style: "bg-emerald-500/10 text-emerald-600 border-emerald-200 dark:text-emerald-400",
    },
    darurat: {
      label: "Darurat",
      style: "bg-rose-500/10 text-rose-600 border-rose-200 dark:text-rose-400",
    },
    maintenance: {
      label: "Maintenance",
      style: "bg-amber-500/10 text-amber-600 border-amber-200 dark:text-amber-400",
    },
    keuangan: {
      label: "Keuangan",
      style: "bg-purple-500/10 text-purple-600 border-purple-200 dark:text-purple-400",
    },
    "lain-lain": {
      label: "Lain-lain",
      style: "bg-slate-500/10 text-slate-600 border-slate-200 dark:text-slate-400",
    },
    "lain lain": {
      label: "Lain-lain",
      style: "bg-slate-500/10 text-slate-600 border-slate-200 dark:text-slate-400",
    },
  };

  const totalWargaCombined = stats.wargaActive + stats.wargaPending;
  const lunasPercent =
    totalWargaCombined > 0 ? Math.round((stats.lunasMonthCount / totalWargaCombined) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* 4 Informative Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Saldo Kas */}
        <Card className="p-5 rounded-2xl flex flex-col justify-between border bg-card hover:shadow-md transition">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                Saldo Kas RT 008/001
              </p>
              <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Wallet className="size-5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold mt-2 tracking-tight text-foreground">
              {rupiah(stats.kasTotal)}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center text-emerald-600 font-medium">
              <TrendingUp className="size-3.5 mr-1" />
              {rupiah(stats.totalMasuk)}
            </span>
            <span className="flex items-center text-rose-500 font-medium">
              <TrendingDown className="size-3.5 mr-1" />
              {rupiah(stats.totalKeluar)}
            </span>
          </div>
        </Card>

        {/* Card 2: Total Warga */}
        <Card className="p-5 rounded-2xl flex flex-col justify-between border bg-card hover:shadow-md transition">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                Total Warga
              </p>
              <div className="size-10 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Users className="size-5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold mt-2 tracking-tight text-foreground">
              {stats.wargaActive}{" "}
              <span className="text-xs font-normal text-muted-foreground">warga aktif</span>
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium text-emerald-600">{stats.wargaActive} Aktif</span>
            <span className="font-medium text-amber-600">{stats.wargaPending} Menunggu</span>
          </div>
        </Card>

        {/* Card 3: Lunas Bulan Ini */}
        <Card className="p-5 rounded-2xl flex flex-col justify-between border bg-card hover:shadow-md transition">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                Lunas Bulan Ini
              </p>
              <div className="size-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <CheckCircle2 className="size-5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold mt-2 tracking-tight text-foreground">
              {stats.lunasMonthCount}{" "}
              <span className="text-xs font-normal text-muted-foreground">pembayaran</span>
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium text-indigo-600">{rupiah(stats.lunasMonthNominal)}</span>
            <span className="font-medium text-muted-foreground">({lunasPercent}% warga)</span>
          </div>
        </Card>

        {/* Card 4: Menunggu Verifikasi */}
        <Card className="p-5 rounded-2xl flex flex-col justify-between border bg-card hover:shadow-md transition">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                Menunggu Verifikasi
              </p>
              <div className="size-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Clock className="size-5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold mt-2 tracking-tight text-foreground">
              {stats.pendingPaymentsCount + stats.wargaPending}{" "}
              <span className="text-xs font-normal text-muted-foreground">item</span>
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium text-amber-600">
              {stats.pendingPaymentsCount} Tagihan ({rupiah(stats.pendingPaymentsNominal)})
            </span>
            <span className="font-medium text-sky-600">{stats.wargaPending} Warga</span>
          </div>
        </Card>
      </div>

      {/* Cashflow Chart (Full Width) */}
      <Card className="p-6 rounded-2xl border bg-card">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="font-bold tracking-tight text-base">Cashflow 6 Bulan Terakhir</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Pemasukan vs Pengeluaran kas RT 008/001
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
              <Bar
                dataKey="masuk"
                fill="oklch(0.68 0.15 155)"
                radius={[8, 8, 0, 0]}
                name="Pemasukan"
              />
              <Bar
                dataKey="keluar"
                fill="oklch(0.62 0.22 25)"
                radius={[8, 8, 0, 0]}
                name="Pengeluaran"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Table: Pengumuman Terbaru (Placing under Cashflow as requested) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold tracking-tight">Pengumuman Terbaru RT 008/001 (3 Terbaru)</h3>
        </div>
        <Card className="rounded-2xl overflow-hidden border">
          {announcements.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Megaphone}
                title="Belum ada pengumuman"
                description="Pengumuman terbaru akan muncul di sini."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] table-fixed text-sm">
                <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                  <tr>
                    <th className="py-3 px-3 w-[6%] text-center font-semibold">No</th>
                    <th className="py-3 px-3 w-[16%] text-left font-semibold whitespace-nowrap">
                      Tanggal Pengumuman
                    </th>
                    <th className="py-3 px-3 w-[14%] text-left font-semibold whitespace-nowrap">
                      Kategori
                    </th>
                    <th className="py-3 px-3 w-[25%] text-left font-semibold">Judul</th>
                    <th className="py-3 px-3 w-[25%] text-left font-semibold">Deskripsi</th>
                    <th className="py-3 px-3 w-[14%] text-center font-semibold whitespace-nowrap">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {announcements.slice(0, 3).map((a, idx) => {
                    const badgeInfo = categoryBadges[a.kategori.toLowerCase()] || {
                      label: a.kategori,
                      style: "bg-secondary text-secondary-foreground",
                    };
                    return (
                      <tr key={a.id} className="hover:bg-secondary/20 transition">
                        <td className="py-3 px-3 text-center text-muted-foreground font-medium text-xs align-middle">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3 text-left text-xs text-muted-foreground whitespace-nowrap align-middle">
                          {formatDDMMYYYY(a.tanggal_kegiatan)}
                        </td>
                        <td className="py-3 px-3 text-left whitespace-nowrap align-middle">
                          <Badge
                            variant="outline"
                            className={`rounded-md text-[10px] uppercase font-bold border px-2 py-0.5 ${badgeInfo.style}`}
                          >
                            {badgeInfo.label}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 text-left align-middle">
                          <p className="font-semibold text-foreground leading-tight line-clamp-2 break-words [overflow-wrap:anywhere]">
                            {a.judul}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-left text-muted-foreground text-xs align-middle">
                          <p className="line-clamp-2 leading-relaxed break-words [overflow-wrap:anywhere]">
                            {a.isi}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="rounded-lg h-8 w-8 p-0"
                            title="Lihat Detail"
                            onClick={() => setSelectedAnnouncement(a)}
                          >
                            <Eye className="size-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Modal Dialog Detail Pengumuman */}
      <Dialog
        open={!!selectedAnnouncement}
        onOpenChange={(o) => !o && setSelectedAnnouncement(null)}
      >
        <DialogContent className="rounded-2xl max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              {selectedAnnouncement &&
                (() => {
                  const badgeInfo = categoryBadges[selectedAnnouncement.kategori.toLowerCase()] || {
                    label: selectedAnnouncement.kategori,
                    style: "bg-secondary text-secondary-foreground",
                  };
                  return (
                    <Badge
                      variant="outline"
                      className={`rounded-md text-[10px] uppercase font-bold border px-2 py-0.5 ${badgeInfo.style}`}
                    >
                      {badgeInfo.label}
                    </Badge>
                  );
                })()}
              <span className="text-xs text-muted-foreground">
                {selectedAnnouncement?.tanggal_kegiatan
                  ? formatDDMMYYYY(selectedAnnouncement.tanggal_kegiatan)
                  : ""}
              </span>
            </div>
            <DialogTitle className="text-xl font-bold leading-tight break-words [overflow-wrap:anywhere]">
              {selectedAnnouncement?.judul}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm text-foreground/90 whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
              {selectedAnnouncement?.isi}
            </p>
            {attachmentUrl && (
              <div className="mt-3 overflow-hidden rounded-xl border max-w-full">
                <img
                  src={attachmentUrl}
                  alt="Lampiran"
                  className="w-full h-auto max-h-[55vh] object-contain rounded-xl"
                />
              </div>
            )}
          </div>
          <DialogFooter className="mt-4">
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => setSelectedAnnouncement(null)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
    nik: string | null;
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
      .select("id,nik,nama,blok_rumah,no_hp,created_at,status")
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
      toast.error((error as Error).message);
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
      toast.error((error as Error).message);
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
    <Card className="p-6 rounded-2xl border bg-card">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-bold tracking-tight text-base">Pendaftaran Menunggu Persetujuan</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Tinjau pendaftaran warga baru.</p>
        </div>
        <Badge
          variant="outline"
          className="rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap bg-primary/5 text-primary border-primary/20"
        >
          {items.length} Menunggu
        </Badge>
      </div>

      {loading ? (
        <div className="py-10 text-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin inline mr-2" />
          Memuat data...
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b text-xs text-muted-foreground uppercase tracking-wider font-semibold text-left">
                <th className="py-3 px-3 w-12 text-center">NO</th>
                <th className="py-3 px-3">NAMA CALON WARGA</th>
                <th className="py-3 px-3 w-40 font-mono">NIK</th>
                <th className="py-3 px-3 w-32">NOMOR RUMAH</th>
                <th className="py-3 px-3 w-40">NO. HANDPHONE</th>
                <th className="py-3 px-3 w-36">TANGGAL DAFTAR</th>
                <th className="py-3 px-3 w-44 text-center">AKSI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10">
                    <UserCheck className="size-8 text-muted-foreground/60 mx-auto mb-2" />
                    <p className="text-sm font-semibold">Belum ada pendaftaran baru</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Permintaan registrasi warga baru akan muncul di sini.
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3 px-3 text-center text-xs font-semibold text-muted-foreground">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                          {p.nama ? p.nama.charAt(0).toUpperCase() : "W"}
                        </div>
                        <span className="font-semibold text-foreground">{p.nama}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {p.nik || "—"}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-muted/60 text-foreground border border-border/50 font-medium">
                        {p.blok_rumah || "—"}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-muted-foreground whitespace-nowrap">
                      {p.no_hp || "—"}
                    </td>
                    <td className="py-3 px-3 text-xs text-muted-foreground whitespace-nowrap">
                      {tanggalSingkat(p.created_at)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <Button
                          size="sm"
                          className="rounded-xl h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-3"
                          onClick={() => approve(p)}
                        >
                          <CheckCircle2 className="size-3.5 mr-1" />
                          Setujui
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-xl h-8 text-xs text-rose-600 hover:bg-rose-50 border-rose-200 dark:border-rose-900/50 font-medium px-3"
                          onClick={() => setRejectFor(p)}
                        >
                          <X className="size-3.5 mr-1" />
                          Tolak
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={!!rejectFor} onOpenChange={(o) => !o && setRejectFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tolak Pendaftaran</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Berikan alasan untuk {rejectFor?.nama}.</p>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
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
    nik: string | null;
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
      .select("id,nik,nama,blok_rumah,no_hp,status")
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
          (p: {
            id: string;
            nik: string | null;
            nama: string;
            blok_rumah: string | null;
            no_hp: string | null;
          }) => ({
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
      (x.nik ?? "").toLowerCase().includes(q.toLowerCase()) ||
      (x.blok_rumah ?? "").toLowerCase().includes(q.toLowerCase()) ||
      (x.no_hp ?? "").toLowerCase().includes(q.toLowerCase()),
  );
  const roleBadges: Record<string, { label: string; style: string }> = {
    superadmin: {
      label: "ADMIN RT 008/001",
      style: "bg-purple-500/10 text-purple-600 border-purple-200 dark:text-purple-400 font-bold",
    },
    admin: {
      label: "KETUA RT 008/001",
      style: "bg-blue-500/10 text-blue-600 border-blue-200 dark:text-blue-400 font-bold",
    },
    bendahara: {
      label: "BENDAHARA RT 008/001",
      style:
        "bg-emerald-500/10 text-emerald-600 border-emerald-200 dark:text-emerald-400 font-bold",
    },
    warga: {
      label: "WARGA RT 008/001",
      style: "bg-slate-500/10 text-slate-700 border-slate-200 dark:text-slate-300 font-bold",
    },
  };

  return (
    <Card className="p-6 rounded-2xl border bg-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h3 className="font-bold tracking-tight text-base">Daftar Warga RT 008/001</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Kelola dan pantau seluruh data warga terdaftar di lingkungan RT 008/001
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="max-w-xs rounded-xl text-xs"
          />
          <Badge
            variant="outline"
            className="rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap bg-primary/5 text-primary border-primary/20"
          >
            {filtered.length} Warga
          </Badge>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b text-xs text-muted-foreground uppercase tracking-wider font-semibold text-left">
              <th className="py-3 px-3 w-12 text-center">NO</th>
              <th className="py-3 px-3">NAMA WARGA</th>
              <th className="py-3 px-3 w-40 font-mono">NIK</th>
              <th className="py-3 px-3 w-32">NOMOR RUMAH</th>
              <th className="py-3 px-3 w-40">NO. HANDPHONE</th>
              <th className="py-3 px-3 w-36">STATUS</th>
              <th className="py-3 px-3 w-24 text-center">AKSI</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                  Tidak ada data warga ditemukan
                </td>
              </tr>
            ) : (
              filtered.map((p, idx) => {
                const roleInfo = roleBadges[p.role.toLowerCase()] || {
                  label: p.role.toUpperCase(),
                  style: "bg-secondary text-secondary-foreground font-semibold",
                };
                return (
                  <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3 px-3 text-center text-xs font-mono text-muted-foreground">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                          {p.nama ? p.nama.charAt(0).toUpperCase() : "W"}
                        </div>
                        <span
                          className="font-semibold text-foreground cursor-pointer hover:underline"
                          onClick={() => setDetailId(p.id)}
                        >
                          {p.nama}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {p.nik || "—"}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-muted/60 text-foreground border border-border/50 font-medium">
                        {p.blok_rumah || "—"}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-muted-foreground whitespace-nowrap">
                      {p.no_hp || "—"}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className={`rounded-md text-[10px] uppercase border px-2 py-0.5 ${roleInfo.style}`}
                      >
                        {roleInfo.label}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-lg h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                          title="Lihat Detail Warga"
                          onClick={() => setDetailId(p.id)}
                        >
                          <Eye className="size-4" />
                        </Button>
                        {p.role === "warga" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="rounded-lg h-8 w-8 p-0 text-destructive/80 hover:text-destructive hover:bg-destructive/10"
                            title="Hapus Data Warga"
                            onClick={() => setDeleteFor(p)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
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
    nik: string | null;
    no_kk?: string | null;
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
  const [complaintsCount, setComplaintsCount] = useState(0);
  const [servicesCount, setServicesCount] = useState(0);
  const [paymentsCount, setPaymentsCount] = useState(0);
  const [ktpSigned, setKtpSigned] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      return;
    }
    (async () => {
      const [{ data: p }, { count: compCount }, { count: layCount }, { count: payCount }] =
        await Promise.all([
          supabase
            .from("profiles")
            .select(
              "id,nik,nama,blok_rumah,no_hp,avatar_url,status,jenis_kelamin,tanggal_lahir,alamat_lengkap,status_tinggal,pekerjaan,emergency_contact,ktp_url,created_at",
            )
            .eq("id", userId)
            .maybeSingle(),
          supabase
            .from("complaints")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId),
          supabase
            .from("data_warga" as never)
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId),
          supabase
            .from("payments")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .eq("status", "lunas"),
        ]);

      let no_kk: string | null = null;
      if (p?.nik || userId) {
        const { data: dw } = await supabase
          .from("data_warga" as never)
          .select("no_kk")
          .or(`user_id.eq.${userId},nik.eq.${p?.nik || ""}`)
          .maybeSingle();
        if ((dw as never)?.no_kk) no_kk = (dw as never).no_kk;
      }

      setProfile(p ? ({ ...p, no_kk } as Detail) : null);
      setComplaintsCount(compCount ?? 0);
      setServicesCount(layCount ?? 0);
      setPaymentsCount(payCount ?? 0);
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
                <Badge
                  variant="secondary"
                  className="rounded-md mt-2 uppercase text-[10px] font-bold"
                >
                  WARGA RT 008/001
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Info icon={UserCheck} label="NIK" value={profile.nik} />
              <Info icon={FileText} label="Nomor KK" value={profile.no_kk || "—"} />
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
              <p className="text-xs font-bold uppercase text-muted-foreground tracking-wider mb-3">
                Statistik Warga
              </p>
              <div className="grid grid-cols-3 gap-3">
                <Card className="p-4 rounded-xl border bg-secondary/20 flex flex-col justify-between">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase">
                    Pengaduan
                  </span>
                  <span className="text-xl font-black mt-2 text-foreground">{complaintsCount}</span>
                </Card>
                <Card className="p-4 rounded-xl border bg-secondary/20 flex flex-col justify-between">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase">
                    Layanan Diajukan
                  </span>
                  <span className="text-xl font-black mt-2 text-foreground">{servicesCount}</span>
                </Card>
                <Card className="p-4 rounded-xl border bg-secondary/20 flex flex-col justify-between">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase">
                    Iuran Dibayar
                  </span>
                  <span className="text-xl font-black mt-2 text-success">{paymentsCount}</span>
                </Card>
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
      attachment_url?: string | null;
      tanggal_kegiatan?: string | null;
    }[]
  >([]);
  const [open, setOpen] = useState(false);
  const [editFor, setEditFor] = useState<{
    id: string;
    judul: string;
    isi: string;
    kategori: string;
    attachment_url?: string | null;
    tanggal_kegiatan?: string | null;
  } | null>(null);
  const [judul, setJudul] = useState("");
  const [isi, setIsi] = useState("");
  const [kategori, setKategori] = useState("umum");
  const [tanggalKegiatan, setTanggalKegiatan] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const res = await supabase
      .from("announcements")
      .select("id,judul,isi,kategori,pinned,created_at,attachment_url,tanggal_kegiatan")
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false });
    let data = res.data;
    const error = res.error;

    if (error && (error as Error).message?.includes("tanggal_kegiatan")) {
      const fallback = await supabase
        .from("announcements")
        .select("id,judul,isi,kategori,pinned,created_at,attachment_url")
        .order("pinned", { ascending: false })
        .order("created_at", { ascending: false });
      data = fallback.data as typeof data;
    }

    const formatted = (
      (data ?? []) as (Record<string, unknown> & {
        tanggal_kegiatan?: string | null;
        created_at?: string;
      })[]
    ).map((item) => ({
      ...item,
      tanggal_kegiatan:
        item.tanggal_kegiatan || (item.created_at ? item.created_at.split("T")[0] : null),
    }));
    setList(formatted as typeof list);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openNew = () => {
    const todayStr = new Date().toISOString().split("T")[0];
    setEditFor(null);
    setJudul("");
    setIsi("");
    setKategori("umum");
    setTanggalKegiatan(todayStr);
    setFile(null);
    setOpen(true);
  };

  const openEdit = (a: (typeof list)[0]) => {
    setEditFor(a);
    setJudul(a.judul);
    setIsi(a.isi);
    setKategori(a.kategori);
    setTanggalKegiatan(a.tanggal_kegiatan ?? "");
    setFile(null);
    setOpen(true);
  };

  const submit = async () => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    if (!judul.trim() || !isi.trim()) {
      toast.error("Judul dan isi pengumuman wajib diisi");
      return;
    }
    if (!tanggalKegiatan) {
      toast.error("Tanggal Pengumuman wajib diisi");
      return;
    }
    if (tanggalKegiatan < todayStr) {
      toast.error("Tanggal Pengumuman tidak boleh kurang dari tanggal hari ini");
      return;
    }
    setBusy(true);

    let attachment_url = editFor?.attachment_url ?? null;
    if (file) {
      const path = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "")}`;
      const { error: upErr } = await supabase.storage.from("pengumuman").upload(path, file);
      if (upErr) {
        toast.error("Gagal mengunggah gambar");
        setBusy(false);
        return;
      }
      attachment_url = path;
    }

    if (editFor) {
      // Update existing
      const payload: Record<string, unknown> = {
        judul,
        isi,
        kategori: kategori as
          | "umum"
          | "kegiatan"
          | "darurat"
          | "maintenance"
          | "keuangan"
          | "lain-lain"
          | "lain lain",
        attachment_url,
        tanggal_kegiatan: tanggalKegiatan || null,
      };
      let { error } = await supabase.from("announcements").update(payload).eq("id", editFor.id);

      if (error && (error as Error).message?.includes("tanggal_kegiatan")) {
        delete payload.tanggal_kegiatan;
        const retry = await supabase.from("announcements").update(payload).eq("id", editFor.id);
        error = retry.error;
      }
      if (error) {
        toast.error((error as Error).message);
        setBusy(false);
        return;
      }

      // Notifikasi ke seluruh warga RT (kecuali superadmin)
      const { data: superRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "superadmin");
      const superIds = new Set((superRoles ?? []).map((s) => s.user_id));
      const { data: activeProfs } = await supabase
        .from("profiles")
        .select("id")
        .eq("status", "active");
      const recipientIds = (activeProfs ?? []).map((p) => p.id).filter((id) => !superIds.has(id));
      if (recipientIds.length) {
        await supabase.from("notifications").insert(
          recipientIds.map((uid) => ({
            user_id: uid,
            judul: "Pengumuman Diperbarui",
            isi: `"${judul}" telah diperbarui oleh pengurus.`,
            tipe: "info",
            link: "/warga",
          })),
        );
      }
      toast.success("Pengumuman diperbarui & warga diberitahu");
    } else {
      // Create new
      const payload: Record<string, unknown> = {
        judul,
        isi,
        kategori: kategori as
          | "umum"
          | "kegiatan"
          | "darurat"
          | "maintenance"
          | "keuangan"
          | "lain-lain"
          | "lain lain",
        created_by: user?.id,
        attachment_url,
        tanggal_kegiatan: tanggalKegiatan || null,
      };
      let { error } = await supabase.from("announcements").insert(payload);

      if (error && (error as Error).message?.includes("tanggal_kegiatan")) {
        delete payload.tanggal_kegiatan;
        const retry = await supabase.from("announcements").insert(payload);
        error = retry.error;
      }
      if (error) {
        toast.error((error as Error).message);
        setBusy(false);
        return;
      }
      toast.success("Pengumuman dipublikasikan");
    }
    setOpen(false);
    setJudul("");
    setIsi("");
    setEditFor(null);
    setFile(null);
    setBusy(false);
    void reload();
  };

  const remove = async (id: string) => {
    if (!confirm("Hapus pengumuman ini?")) return;
    await supabase.from("announcements").delete().eq("id", id);
    void reload();
  };

  const categoryBadges: Record<string, { label: string; style: string }> = {
    umum: {
      label: "Umum",
      style: "bg-blue-500/10 text-blue-600 border-blue-200 dark:text-blue-400",
    },
    kegiatan: {
      label: "Kegiatan",
      style: "bg-emerald-500/10 text-emerald-600 border-emerald-200 dark:text-emerald-400",
    },
    darurat: {
      label: "Darurat",
      style: "bg-rose-500/10 text-rose-600 border-rose-200 dark:text-rose-400",
    },
    maintenance: {
      label: "Maintenance",
      style: "bg-amber-500/10 text-amber-600 border-amber-200 dark:text-amber-400",
    },
    keuangan: {
      label: "Keuangan",
      style: "bg-purple-500/10 text-purple-600 border-purple-200 dark:text-purple-400",
    },
    "lain-lain": {
      label: "Lain-lain",
      style: "bg-slate-500/10 text-slate-600 border-slate-200 dark:text-slate-400",
    },
    "lain lain": {
      label: "Lain-lain",
      style: "bg-slate-500/10 text-slate-600 border-slate-200 dark:text-slate-400",
    },
  };

  return (
    <Card className="p-6 rounded-2xl border bg-card">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-bold tracking-tight text-base">Kelola Pengumuman RT</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {list.length} pengumuman terpublikasi
          </p>
        </div>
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
                    {[
                      { value: "umum", label: "umum" },
                      { value: "kegiatan", label: "kegiatan" },
                      { value: "darurat", label: "darurat" },
                      { value: "lain-lain", label: "lain lain" },
                    ].map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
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
              <div>
                <Label>Tanggal Pengumuman</Label>
                <div className="mt-1.5">
                  <DatePickerDDMMYYYY
                    value={tanggalKegiatan}
                    onChange={setTanggalKegiatan}
                    disablePast
                  />
                </div>
              </div>
              <div>
                <Label>Gambar (Opsional)</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="mt-1.5 rounded-xl cursor-pointer"
                />
                {(editFor?.attachment_url || file) && (
                  <p className="text-[10px] text-muted-foreground mt-1 text-right">
                    {file ? "Gambar baru akan diunggah" : "Pengumuman memiliki gambar"}
                  </p>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={() => setOpen(false)}
                disabled={busy}
              >
                Batal
              </Button>
              <Button
                disabled={!judul || !isi || !tanggalKegiatan || busy}
                onClick={submit}
                className="rounded-xl"
              >
                {busy ? <Loader2 className="size-4 animate-spin mr-1" /> : null}
                {editFor ? "Simpan Perubahan" : "Publikasikan"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="Belum ada pengumuman"
          description='Klik "Pengumuman Baru" untuk membuat pengumuman pertama.'
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] table-fixed text-sm">
            <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
              <tr>
                <th className="py-3 px-3 w-[6%] text-center font-semibold">No</th>
                <th className="py-3 px-3 w-[16%] text-left font-semibold whitespace-nowrap">
                  Tanggal Pengumuman
                </th>
                <th className="py-3 px-3 w-[14%] text-left font-semibold whitespace-nowrap">
                  Kategori
                </th>
                <th className="py-3 px-3 w-[25%] text-left font-semibold">Judul</th>
                <th className="py-3 px-3 w-[25%] text-left font-semibold">Deskripsi</th>
                <th className="py-3 px-3 w-[14%] text-center font-semibold whitespace-nowrap">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {list.map((a, idx) => {
                const badgeInfo = categoryBadges[a.kategori.toLowerCase()] || {
                  label: a.kategori,
                  style: "bg-secondary text-secondary-foreground",
                };
                const todayStr = new Date().toISOString().split("T")[0];
                const isExpired = !!(a.tanggal_kegiatan && a.tanggal_kegiatan < todayStr);
                return (
                  <tr key={a.id} className="hover:bg-secondary/20 transition">
                    <td className="py-3 px-3 text-center text-muted-foreground font-medium text-xs align-middle">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3 text-left text-xs text-muted-foreground whitespace-nowrap align-middle">
                      {formatDDMMYYYY(a.tanggal_kegiatan)}
                    </td>
                    <td className="py-3 px-3 text-left whitespace-nowrap align-middle">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={`rounded-md text-[10px] uppercase font-bold border px-2 py-0.5 ${badgeInfo.style}`}
                        >
                          {badgeInfo.label}
                        </Badge>
                        {isExpired ? (
                          <Badge
                            variant="outline"
                            className="rounded-md text-[9px] px-1.5 py-0 bg-rose-500/10 text-rose-600 border-rose-200 dark:text-rose-400"
                          >
                            Tidak Aktif
                          </Badge>
                        ) : null}
                        {a.pinned && (
                          <Badge className="rounded-md text-[9px] px-1.5 py-0">Pinned</Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-left align-middle">
                      <p className="font-semibold text-foreground leading-tight line-clamp-2 break-words [overflow-wrap:anywhere]">
                        {a.judul}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-left text-muted-foreground text-xs align-middle">
                      <p className="line-clamp-2 leading-relaxed break-words [overflow-wrap:anywhere]">
                        {a.isi}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-lg h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                          title="Edit Pengumuman"
                          onClick={() => openEdit(a)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-lg h-8 w-8 p-0 text-destructive/80 hover:text-destructive hover:bg-destructive/10"
                          title="Hapus Pengumuman"
                          onClick={() => remove(a.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </td>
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

// ============== KELUHAN / PENGADUAN ==============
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
  const [openComplaint, setOpenComplaint] = useState<C | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const reload = async () => {
    const from = page * PAGE,
      to = from + PAGE - 1;
    let countQuery = supabase.from("complaints").select("id", { count: "exact", head: true });
    if (statusFilter !== "all") {
      countQuery = countQuery.eq("status", statusFilter as never);
    }
    const { count: tc } = await countQuery;
    setTotalCount(tc ?? 0);

    let query = supabase
      .from("complaints")
      .select("id,judul,kategori,deskripsi,status,created_at,user_id")
      .order("created_at", { ascending: false });

    if (statusFilter !== "all") {
      query = query.eq("status", statusFilter as never);
    }

    const { data: complaints } = await query.range(from, to);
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
  }, [statusFilter, page]);

  const setStatus = async (
    id: string,
    status: "pending" | "processing" | "completed" | "rejected",
  ) => {
    const target = list.find((c) => c.id === id);
    const { error } = await supabase.from("complaints").update({ status }).eq("id", id);
    if (error) {
      toast.error((error as Error).message);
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

  const statusStyle = (s: string) => {
    if (s === "completed") return "bg-emerald-500/10 text-emerald-600 border-emerald-200";
    if (s === "processing") return "bg-blue-500/10 text-blue-600 border-blue-200";
    return "bg-amber-500/10 text-amber-600 border-amber-200";
  };

  const statusLabel = (s: string) => {
    if (s === "completed") return "Selesai";
    if (s === "processing") return "Proses";
    return "Menunggu";
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Kelola Pengaduan</h2>
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Status</SelectItem>
            <SelectItem value="pending">Menunggu</SelectItem>
            <SelectItem value="processing">Proses</SelectItem>
            <SelectItem value="completed">Selesai</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="rounded-2xl overflow-hidden border">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] table-fixed text-sm">
            <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
              <tr>
                <th className="py-3 px-4 w-[8%] text-center font-semibold">Id</th>
                <th className="py-3 px-4 w-[24%] text-left font-semibold">Username</th>
                <th className="py-3 px-4 w-[38%] text-left font-semibold">Keterangan</th>
                <th className="py-3 px-4 w-[16%] text-center font-semibold whitespace-nowrap">
                  Tanggal
                </th>
                <th className="py-3 px-4 w-[14%] text-center font-semibold whitespace-nowrap">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {list.map((c, idx) => (
                <tr
                  key={c.id}
                  className="hover:bg-secondary/20 transition cursor-pointer"
                  onClick={() => setOpenComplaint(c)}
                >
                  <td className="py-3 px-4 text-center text-xs font-mono text-muted-foreground align-middle whitespace-nowrap">
                    {page * PAGE + idx + 1}
                  </td>
                  <td className="py-3 px-4 text-left text-xs align-middle font-semibold text-foreground">
                    <p className="line-clamp-1 break-words">{c.profiles?.nama ?? "Warga"}</p>
                  </td>
                  <td className="py-3 px-4 text-left align-middle">
                    <p className="font-semibold text-foreground leading-tight text-xs break-words [overflow-wrap:anywhere]">
                      {c.judul}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-center text-xs text-muted-foreground whitespace-nowrap align-middle">
                    {c.created_at ? formatDDMMYYYY(c.created_at.split("T")[0]) : "-"}
                  </td>
                  <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                    <Badge
                      variant="outline"
                      className={`rounded-md text-[10px] uppercase font-bold border px-2 py-0.5 ${statusStyle(c.status)}`}
                    >
                      {statusLabel(c.status)}
                    </Badge>
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12">
                    <EmptyState
                      icon={MessageSquareWarning}
                      title="Tidak ada pengaduan warga"
                      description="Pengaduan baru dari warga akan ditampilkan di sini."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Pager page={page} total={totalCount} pageSize={PAGE} onPage={setPage} />

      {openComplaint && (
        <ComplaintThread
          open={!!openComplaint}
          onOpenChange={(o) => !o && setOpenComplaint(null)}
          complaint={openComplaint}
          onStatusChange={(newStatus) => {
            void setStatus(openComplaint.id, newStatus);
            setOpenComplaint((prev) => (prev ? { ...prev, status: newStatus } : null));
          }}
        />
      )}
    </div>
  );
}

function ComplaintThread({
  open,
  onOpenChange,
  complaint,
  onStatusChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  complaint: {
    id: string;
    judul: string;
    deskripsi?: string;
    status?: string;
    user_id: string;
    profiles: { nama: string | null } | null;
  };
  onStatusChange?: (status: "pending" | "processing" | "completed" | "rejected") => void;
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
          <DialogTitle className="text-base font-bold flex items-center justify-between gap-2 pr-6">
            <span className="line-clamp-1">Percakapan: {complaint.judul}</span>
          </DialogTitle>
          {complaint.deskripsi && (
            <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{complaint.deskripsi}</p>
          )}
        </DialogHeader>

        {onStatusChange && (
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-secondary/30 border text-xs">
            <span className="text-muted-foreground font-medium whitespace-nowrap">
              Ubah Status:
            </span>
            <div className="flex gap-1.5 overflow-x-auto">
              <Button
                size="sm"
                variant={complaint.status === "pending" ? "default" : "outline"}
                className="h-7 text-[11px] rounded-lg px-2.5"
                onClick={() => onStatusChange("pending")}
              >
                Menunggu
              </Button>
              <Button
                size="sm"
                variant={complaint.status === "processing" ? "default" : "outline"}
                className="h-7 text-[11px] rounded-lg px-2.5"
                onClick={() => onStatusChange("processing")}
              >
                Proses
              </Button>
              <Button
                size="sm"
                variant={complaint.status === "completed" ? "default" : "outline"}
                className="h-7 text-[11px] rounded-lg px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => onStatusChange("completed")}
              >
                Selesai
              </Button>
            </div>
          </div>
        )}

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

function BillDetailDialog({
  bill,
  open,
  onOpenChange,
}: {
  bill: Record<string, unknown> | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  if (!bill) return null;
  const nominal = Number(bill.nominal ?? 0);
  const statusStr = String(bill.status ?? "");
  const judulStr = String(bill.judul ?? "");
  const periodeStr = bill.periode ? String(bill.periode) : "-";
  const dueDateStr = bill.due_date ? String(bill.due_date) : null;
  const createdAtStr = String(bill.created_at ?? new Date().toISOString());
  const deskripsiStr = bill.deskripsi ? String(bill.deskripsi) : "Tidak ada deskripsi tambahan.";
  const rejReasonStr = bill.rejection_reason ? String(bill.rejection_reason) : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-lg">
        <DialogHeader>
          <DialogTitle>Detail Pemasukan</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 my-2 text-sm">
          <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/50 border">
            <div>
              <p className="text-xs text-muted-foreground uppercase font-semibold">
                Nominal Pemasukan
              </p>
              <p className="text-2xl font-extrabold text-success mt-1">{rupiah(nominal)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground uppercase font-semibold mb-1">Status</p>
              <Badge variant="outline" className="rounded-md uppercase font-bold text-[10px]">
                {statusStr === "pending_approval"
                  ? "Menunggu"
                  : statusStr === "approved"
                    ? "Disetujui"
                    : "Ditolak"}
              </Badge>
            </div>
          </div>
          <div className="border rounded-xl p-4 bg-card grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-muted-foreground">Nama Tagihan</p>
              <p className="font-bold text-foreground mt-0.5">{judulStr}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Periode</p>
              <p className="font-medium text-foreground mt-0.5">{periodeStr}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Jatuh Tempo</p>
              <p className="font-medium text-foreground mt-0.5">
                {dueDateStr ? tanggalSingkat(dueDateStr) : "-"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Tanggal Dibuat</p>
              <p className="font-medium text-foreground mt-0.5">
                {new Date(createdAtStr).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
            </div>
          </div>
          <div className="border rounded-xl p-4 bg-card">
            <p className="text-xs text-muted-foreground">Deskripsi / Keterangan</p>
            <p className="text-foreground mt-1 whitespace-pre-line leading-relaxed">
              {deskripsiStr}
            </p>
          </div>
          {statusStr === "archived" && rejReasonStr && (
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive">
              <span className="font-bold">Alasan Penolakan:</span> {rejReasonStr}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            className="rounded-xl w-full"
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
        </DialogFooter>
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
    due_date: string | null;
    status: string;
    created_at: string;
    created_by: string | null;
    target_user_id: string | null;
    rejection_reason: string | null;
  };
  const [items, setItems] = useState<BillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [wargaList, setWargaList] = useState<Record<string, unknown>[]>([]);
  const [rejectFor, setRejectFor] = useState<BillItem | null>(null);
  const [selectedBill, setSelectedBill] = useState<BillItem | null>(null);
  const [reason, setReason] = useState("");
  const [tab, setTab] = useState<"pending" | "approved" | "rejected" | "all">("all");
  const [page, setPage] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [approvedCount, setApprovedCount] = useState(0);
  const [rejectedCount, setRejectedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const [pendingTotal, setPendingTotal] = useState(0);
  const [approvedTotal, setApprovedTotal] = useState(0);
  const [rejectedTotal, setRejectedTotal] = useState(0);

  const reload = async () => {
    setLoading(true);
    const from = page * PAGE,
      to = from + PAGE - 1;

    const [{ data: allBills }, wargaRes] = await Promise.all([
      supabase.from("bills").select("status,nominal"),
      getRtWargaList(),
    ]);

    setWargaList(wargaRes ?? []);

    let pc = 0,
      pt = 0;
    let ac = 0,
      at = 0;
    let rc = 0,
      rt = 0;
    let tc = 0;

    if (allBills) {
      tc = allBills.length;
      for (const b of allBills) {
        const nominal = Number(b.nominal || 0);
        const statusStr = b.status as string;
        if (statusStr === "pending_approval") {
          pc++;
          pt += nominal;
        } else if (statusStr === "approved") {
          ac++;
          at += nominal;
        } else if (statusStr === "archived" || statusStr === "rejected") {
          rc++;
          rt += nominal;
        }
      }
    }

    setPendingCount(pc);
    setPendingTotal(pt);
    setApprovedCount(ac);
    setApprovedTotal(at);
    setRejectedCount(rc);
    setRejectedTotal(rt);
    setTotalCount(tc);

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
          : tab === "rejected"
            ? query.eq("status", "archived")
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
      toast.error((error as Error).message);
      return;
    }

    let recipientIds: string[] = [];
    if (b.target_user_id) {
      recipientIds = [b.target_user_id];
    } else {
      const { data: superRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "superadmin");
      const superIds = new Set((superRoles ?? []).map((s) => s.user_id));
      const { data: activeProfs } = await supabase
        .from("profiles")
        .select("id")
        .eq("status", "active");
      recipientIds = (activeProfs ?? []).map((p) => p.id).filter((id) => !superIds.has(id));
    }
    if (recipientIds.length) {
      await supabase.from("notifications").insert(
        recipientIds.map((uid) => ({
          user_id: uid,
          judul: "Tagihan Baru Tersedia",
          isi: `${b.judul} — ${rupiah(Number(b.nominal))}. Jatuh tempo ${b.due_date ? tanggalSingkat(b.due_date) : "-"}. Silakan bayar melalui menu Tagihan.`,
          tipe: "info",
          link: "/warga",
        })),
      );
    }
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
      toast.error((error as Error).message);
      return;
    }
    toast.success("Tagihan ditolak");
    setRejectFor(null);
    setReason("");
    void reload();
  };

  const wargaName = (id: string | null) =>
    id ? (wargaList.find((w) => w.id === id)?.nama ?? "Warga") : "Semua Warga";

  const activeTabCount =
    tab === "pending"
      ? pendingCount
      : tab === "approved"
        ? approvedCount
        : tab === "rejected"
          ? rejectedCount
          : totalCount;

  return (
    <div className="space-y-5">
      {/* Stat Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card
          className={`p-5 rounded-2xl border bg-card relative overflow-hidden group hover:shadow-md transition-all cursor-pointer ${
            tab === "pending" ? "ring-2 ring-amber-500" : ""
          }`}
          onClick={() => {
            setTab("pending");
            setPage(0);
          }}
        >
          <div className="flex justify-between items-start">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Clock className="size-3.5 text-amber-500" />
                Pengajuan
              </span>
              <h3 className="text-3xl font-extrabold tracking-tight mt-1 text-amber-600 dark:text-amber-400">
                {pendingCount}
              </h3>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock className="size-5" />
            </div>
          </div>
        </Card>

        <Card
          className={`p-5 rounded-2xl border bg-card relative overflow-hidden group hover:shadow-md transition-all cursor-pointer ${
            tab === "approved" ? "ring-2 ring-emerald-500" : ""
          }`}
          onClick={() => {
            setTab("approved");
            setPage(0);
          }}
        >
          <div className="flex justify-between items-start">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-500" />
                Disetujui
              </span>
              <h3 className="text-3xl font-extrabold tracking-tight mt-1 text-emerald-600 dark:text-emerald-400">
                {approvedCount}
              </h3>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-5" />
            </div>
          </div>
        </Card>

        <Card
          className={`p-5 rounded-2xl border bg-card relative overflow-hidden group hover:shadow-md transition-all cursor-pointer ${
            tab === "rejected" ? "ring-2 ring-rose-500" : ""
          }`}
          onClick={() => {
            setTab("rejected");
            setPage(0);
          }}
        >
          <div className="flex justify-between items-start">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <X className="size-3.5 text-rose-500" />
                Ditolak
              </span>
              <h3 className="text-3xl font-extrabold tracking-tight mt-1 text-rose-600 dark:text-rose-400">
                {rejectedCount}
              </h3>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <X className="size-5" />
            </div>
          </div>
        </Card>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <h3 className="font-bold tracking-tight text-base">Persetujuan Pemasukan RT</h3>
        <Tabs
          value={tab}
          onValueChange={(v) => {
            setTab(v as "pending" | "approved" | "rejected" | "all");
            setPage(0);
          }}
        >
          <TabsList className="rounded-xl">
            <TabsTrigger value="all" className="rounded-lg text-xs">
              Semua ({totalCount})
            </TabsTrigger>
            <TabsTrigger value="pending" className="rounded-lg text-xs">
              Pengajuan ({pendingCount})
            </TabsTrigger>
            <TabsTrigger value="approved" className="rounded-lg text-xs">
              Disetujui ({approvedCount})
            </TabsTrigger>
            <TabsTrigger value="rejected" className="rounded-lg text-xs">
              Ditolak ({rejectedCount})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <Card className="rounded-2xl overflow-hidden border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] table-fixed text-sm">
            <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
              <tr>
                <th className="py-3.5 px-3 w-[5%] text-center font-semibold whitespace-nowrap">
                  Id
                </th>
                <th className="py-3.5 px-3 w-[13%] text-left font-semibold whitespace-nowrap">
                  Username
                </th>
                <th className="py-3.5 px-3 w-[14%] text-left font-semibold">Jenis Pemasukan</th>
                <th className="py-3.5 px-3 w-[18%] text-left font-semibold">Keterangan</th>
                <th className="py-3.5 px-3 w-[11%] text-left font-semibold whitespace-nowrap">
                  Tanggal
                </th>
                <th className="py-3.5 px-3 w-[11%] text-right font-semibold whitespace-nowrap">
                  Nominal
                </th>
                <th className="py-3.5 px-3 w-[10%] text-center font-semibold whitespace-nowrap">
                  Bukti Pembayaran
                </th>
                <th className="py-3.5 px-3 w-[8%] text-center font-semibold whitespace-nowrap">
                  Status
                </th>
                <th className="py-3.5 px-3 w-[10%] text-center font-semibold whitespace-nowrap">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-muted-foreground text-xs">
                    <Loader2 className="size-4 animate-spin inline mr-2" />
                    Memuat data pemasukan...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10">
                    <Receipt className="size-8 text-muted-foreground/60 mx-auto mb-2" />
                    <p className="text-sm font-semibold">Tidak ada data pemasukan</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Belum ada data tagihan pemasukan.
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((b, idx) => {
                  const isPending = b.status === "pending_approval";
                  const isApproved = b.status === "approved";
                  const isRejected = b.status === "archived" || b.status === "rejected";

                  return (
                    <tr key={b.id} className="hover:bg-muted/40 transition-colors">
                      <td className="py-3.5 px-3 text-center font-mono text-xs text-muted-foreground align-middle whitespace-nowrap">
                        {page * PAGE + idx + 1}
                      </td>
                      <td className="py-3.5 px-3 text-xs text-foreground font-medium align-middle whitespace-nowrap truncate">
                        {wargaName(b.target_user_id)}
                      </td>
                      <td className="py-3.5 px-3 align-middle">
                        <p className="font-semibold text-foreground leading-tight text-xs break-words">
                          {b.judul || "-"}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-muted-foreground align-middle">
                        <p className="line-clamp-2 leading-relaxed break-words">
                          {b.deskripsi || "Iuran Warga RT 008"}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-left text-xs text-muted-foreground whitespace-nowrap align-middle">
                        {b.due_date
                          ? formatDDMMYYYY(b.due_date)
                          : b.created_at
                            ? formatDDMMYYYY(b.created_at.split("T")[0])
                            : "-"}
                      </td>
                      <td className="py-3.5 px-3 text-right font-semibold text-xs text-foreground whitespace-nowrap align-middle">
                        {b.nominal ? rupiah(Number(b.nominal)) : "-"}
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-xl h-8 text-xs px-2"
                          onClick={() => setSelectedBill(b)}
                          title="Lihat Bukti"
                        >
                          <Eye className="size-3.5 mr-1" /> Lihat Bukti
                        </Button>
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                        {isApproved ? (
                          <Badge
                            variant="outline"
                            className="rounded-md text-[10px] uppercase font-bold bg-emerald-500/10 text-emerald-600 border-emerald-200"
                          >
                            Disetujui
                          </Badge>
                        ) : isPending ? (
                          <Badge
                            variant="outline"
                            className="rounded-md text-[10px] uppercase font-bold bg-amber-500/10 text-amber-600 border-amber-200"
                          >
                            Pengajuan
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="rounded-md text-[10px] uppercase font-bold bg-rose-500/10 text-rose-600 border-rose-200"
                          >
                            Ditolak
                          </Badge>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                        {isPending ? (
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              size="sm"
                              className="rounded-lg h-7 text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-2"
                              onClick={() => approve(b)}
                              title="Setujui Tagihan"
                            >
                              <CheckCircle2 className="size-3 mr-1" />
                              Setujui
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-lg h-7 text-[10px] border-rose-200 text-rose-600 hover:bg-rose-50 px-2"
                              onClick={() => setRejectFor(b)}
                              title="Tolak Tagihan"
                            >
                              <X className="size-3 mr-1" />
                              Tolak
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground font-medium">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-4">
          <Pager page={page} total={activeTabCount} pageSize={PAGE} onPage={setPage} />
        </div>
      </Card>

      <Dialog open={!!rejectFor} onOpenChange={(o) => !o && setRejectFor(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Tolak Tagihan</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Berikan alasan penolakan untuk tagihan "<b>{rejectFor?.judul}</b>".
          </p>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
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

      <BillDetailDialog
        bill={selectedBill}
        open={selectedBill !== null}
        onOpenChange={(v) => {
          if (!v) setSelectedBill(null);
        }}
      />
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
    judul?: string;
  };
  const [txs, setTxs] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const [rtInfo, setRtInfo] = useState<{
    nama?: string;
    alamat?: string;
    kas_awal?: number;
  } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportMonth, setExportMonth] = useState<string>("all");
  const [ketuaRtName, setKetuaRtName] = useState<string>("");
  const [bendaharaName, setBendaharaName] = useState<string>("");
  const [filterMonths, setFilterMonths] = useState<number>(6);

  useEffect(() => {
    (async () => {
      const { data: txData } = await supabase
        .from("finance_transactions")
        .select("id,tipe,kategori,nominal,tanggal,deskripsi")
        .order("tanggal", { ascending: false });

      let mappedTxs: Tx[] = [];
      if (txData && txData.length > 0) {
        const txIds = txData.map((t) => t.id);
        const { data: reqData } = await supabase
          .from("expense_requests")
          .select("title,description,finance_transaction_id")
          .in("finance_transaction_id", txIds);

        const reqMap = new Map((reqData ?? []).map((r) => [r.finance_transaction_id, r]));
        mappedTxs = txData.map((t) => {
          const req = reqMap.get(t.id);
          return {
            ...t,
            judul: req?.title || t.deskripsi || t.kategori,
          };
        });
      }
      setTxs(mappedTxs);
      setLoading(false);
    })();

    const fetchRtInfo = async () => {
      const { data: settingsData } = await supabase
        .from("settings")
        .select("*")
        .eq("key", "rt_info")
        .maybeSingle();
      if (settingsData?.value) {
        setRtInfo(settingsData.value as { nama?: string; alamat?: string; kas_awal?: number });
      }

      try {
        const staff = await getRtStaffNames();
        if (staff) {
          if (staff.adminName) setKetuaRtName(staff.adminName);
          if (staff.bendaharaName) setBendaharaName(staff.bendaharaName);
        }
      } catch (err) {
        console.error("Error fetching staff names:", err);
      }
    };
    void fetchRtInfo();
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
          key: k,
          label: new Date(y, m, 1).toLocaleString("id-ID", { month: "long", year: "numeric" }),
          saldo: v.masuk - v.keluar,
          ...v,
        };
      });
  }, [txs]);

  const exportRekeningKoran = (format: "csv" | "print") => {
    const kasAwal = rtInfo?.kas_awal ?? 0;
    let filteredTxs = [...txs];
    let startBalance = kasAwal;
    let periodeLabel = "Semua Periode";

    if (exportMonth !== "all") {
      const [targetYear, targetMonthIndex] = exportMonth.split("-").map(Number);
      const targetDate = new Date(targetYear, targetMonthIndex, 1);

      const txsBefore = txs.filter((t) => {
        const d = new Date(t.tanggal);
        return (
          d.getFullYear() < targetYear ||
          (d.getFullYear() === targetYear && d.getMonth() < targetMonthIndex)
        );
      });
      const sumBefore = txsBefore.reduce(
        (acc, t) => acc + (t.tipe === "masuk" ? Number(t.nominal) : -Number(t.nominal)),
        0,
      );
      startBalance = kasAwal + sumBefore;

      filteredTxs = txs.filter((t) => {
        const d = new Date(t.tanggal);
        return d.getFullYear() === targetYear && d.getMonth() === targetMonthIndex;
      });
      periodeLabel = targetDate.toLocaleString("id-ID", { month: "long", year: "numeric" });
    } else {
      startBalance = kasAwal;
    }

    const sorted = [...filteredTxs].sort(
      (a, b) => new Date(a.tanggal).getTime() - new Date(b.tanggal).getTime(),
    );

    if (format === "csv") {
      let running = startBalance;
      const rows = sorted.map((t) => {
        const masuk = t.tipe === "masuk" ? Number(t.nominal) : 0;
        const keluar = t.tipe === "keluar" ? Number(t.nominal) : 0;
        running += masuk - keluar;
        return [
          tanggalSingkat(t.tanggal),
          t.judul || `${t.kategori}${t.deskripsi ? ` — ${t.deskripsi}` : ""}`,
          masuk,
          keluar,
          running,
        ];
      });
      exportCsv(
        `rekening-koran-${periodeLabel.replace(/\s+/g, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`,
        ["Tanggal", "Keterangan", "Masuk", "Keluar", "Saldo"],
        rows,
      );
      toast.success("Rekening Koran CSV diunduh");
    } else {
      const getCity = () => {
        if (rtInfo?.alamat) {
          const parts = rtInfo.alamat.split(",");
          if (parts.length > 1) {
            return parts[parts.length - 1].trim();
          }
          return rtInfo.alamat.trim();
        }
        return "Jakarta";
      };
      const kota = getCity();

      let totalPemasukan = 0;
      let totalPengeluaran = 0;
      let currentSaldo = startBalance;

      const pemasukans = sorted.filter((t) => t.tipe === "masuk");
      const pengeluarans = sorted.filter((t) => t.tipe === "keluar");

      const formatRupiah = (val: number) => {
        return "Rp " + Number(val).toLocaleString("id-ID");
      };

      const pemasukanRowsHtml =
        pemasukans.length > 0
          ? pemasukans
              .map((t, idx) => {
                const val = Number(t.nominal);
                totalPemasukan += val;
                currentSaldo += val;
                return `
              <tr>
                <td class="text-center">${idx + 1}</td>
                <td>${t.judul || t.kategori} ${t.deskripsi ? `<span style="color:#4b5563;">(${t.deskripsi})</span>` : ""}</td>
                <td class="text-right">${formatRupiah(val)}</td>
                <td></td>
                <td class="text-right">${formatRupiah(currentSaldo)}</td>
              </tr>
            `;
              })
              .join("")
          : `<tr><td colspan="5" class="text-center" style="padding:12px; color:#6b7280;">Tidak ada pemasukan untuk periode ini</td></tr>`;

      const pengeluaranRowsHtml =
        pengeluarans.length > 0
          ? pengeluarans
              .map((t, idx) => {
                const val = Number(t.nominal);
                totalPengeluaran += val;
                currentSaldo -= val;
                return `
              <tr>
                <td class="text-center">${idx + 1}</td>
                <td>${t.judul || t.kategori} ${t.deskripsi ? `<span style="color:#4b5563;">(${t.deskripsi})</span>` : ""}</td>
                <td></td>
                <td class="text-right">${formatRupiah(val)}</td>
                <td class="text-right">${formatRupiah(currentSaldo)}</td>
              </tr>
            `;
              })
              .join("")
          : `<tr><td colspan="5" class="text-center" style="padding:12px; color:#6b7280;">Tidak ada pengeluaran untuk periode ini</td></tr>`;

      const htmlContent = `
        <!DOCTYPE html>
        <html lang="id">
        <head>
          <meta charset="UTF-8">
          <title>Rekening Koran Kas RT - ${periodeLabel}</title>
          <style>
            body {
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              color: #111827;
              margin: 30px;
              line-height: 1.4;
            }
            .header {
              text-align: center;
              margin-bottom: 24px;
              border-bottom: 2px solid #1f2937;
              padding-bottom: 12px;
            }
            .header h1 {
              font-size: 18px;
              font-weight: 800;
              margin: 0 0 4px 0;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .header p {
              font-size: 11px;
              margin: 0;
              color: #4b5563;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              font-size: 11px;
              margin-top: 15px;
              margin-bottom: 30px;
            }
            th, td {
              border: 1px solid #1f2937;
              padding: 8px 12px;
              vertical-align: middle;
            }
            th {
              font-weight: 700;
              text-transform: uppercase;
              background-color: #f3f4f6;
              text-align: center;
            }
            .text-center { text-align: center; }
            .text-left { text-align: left; }
            .text-right { text-align: right; }
            .font-bold { font-weight: 700; }
            .indent { padding-left: 20px; }
            .section-title {
              font-weight: 700;
              background-color: #f9fafb;
            }
            .total-row {
              font-weight: 700;
              background-color: #f3f4f6;
            }
            .no-print-btn {
              display: inline-flex;
              align-items: center;
              background-color: #2563eb;
              color: white;
              border: none;
              padding: 8px 16px;
              font-size: 12px;
              font-weight: 600;
              border-radius: 6px;
              cursor: pointer;
              margin-bottom: 20px;
              gap: 6px;
              text-decoration: none;
            }
            .no-print-btn:hover {
              background-color: #1d4ed8;
            }
            @media print {
              .no-print {
                display: none !important;
              }
              body {
                margin: 0;
              }
            }
          </style>
        </head>
        <body>
          <div class="no-print" style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e5e7eb; padding-bottom: 12px; margin-bottom: 20px;">
            <div style="font-size: 13px; color: #4b5563;">
              Laporan Rekening Koran siap dicetak. Gunakan tombol di samping atau tekan <strong>Ctrl + P</strong> untuk mencetak / menyimpan ke PDF.
            </div>
            <button class="no-print-btn" onclick="window.print()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
              Cetak / Simpan PDF
            </button>
          </div>

          <div class="header">
            <h1>${rtInfo?.nama || "PENGURUS RT 00 / RW 00"}</h1>
            <p>${rtInfo?.alamat || "Alamat belum diatur di menu settings"}</p>
            <div style="font-size: 13px; font-weight: 700; margin-top: 10px; text-transform: uppercase;">
              LAPORAN REKENING KORAN BULANAN
            </div>
            <div style="font-size: 12px; font-weight: 600; margin-top: 2px;">
              Periode: ${periodeLabel}
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 40px;">No</th>
                <th>Uraian</th>
                <th style="width: 140px;">Pemasukan</th>
                <th style="width: 140px;">Pengeluaran</th>
                <th style="width: 150px;">Saldo</th>
              </tr>
            </thead>
            <tbody>
              <!-- I. SALDO AWAL -->
              <tr class="section-title">
                <td class="text-center font-bold">I.</td>
                <td class="font-bold">SALDO BULAN SEBELUMNYA</td>
                <td></td>
                <td></td>
                <td class="text-right font-bold">${formatRupiah(startBalance)}</td>
              </tr>

              <!-- II. PEMASUKAN -->
              <tr class="section-title">
                <td class="text-center font-bold">II.</td>
                <td class="font-bold" colspan="4">PEMASUKAN</td>
              </tr>
              ${pemasukanRowsHtml}
              <tr class="total-row">
                <td></td>
                <td class="indent font-bold">Jumlah Pemasukan</td>
                <td></td>
                <td></td>
                <td class="text-right font-bold">${formatRupiah(totalPemasukan)}</td>
              </tr>

              <!-- III. PENGELUARAN -->
              <tr class="section-title">
                <td class="text-center font-bold">III.</td>
                <td class="font-bold" colspan="4">PENGELUARAN</td>
              </tr>
              ${pengeluaranRowsHtml}
              <tr class="total-row">
                <td></td>
                <td class="indent font-bold">Jumlah Pengeluaran</td>
                <td></td>
                <td></td>
                <td class="text-right font-bold">${formatRupiah(totalPengeluaran)}</td>
              </tr>

              <!-- SUMMARY TOTALS -->
              <tr class="section-title">
                <td class="text-center font-bold" colspan="2">JUMLAH KAS (SALDO AWAL + PEMASUKAN)</td>
                <td></td>
                <td></td>
                <td class="text-right font-bold">${formatRupiah(startBalance + totalPemasukan)}</td>
              </tr>
              <tr class="section-title" style="background-color: #f3f4f6;">
                <td class="text-center font-bold" colspan="2">SALDO AKHIR (KAS SAAT INI)</td>
                <td></td>
                <td></td>
                <td class="text-right font-bold" style="font-size: 12px; border-bottom: 3px double #1f2937;">${formatRupiah(startBalance + totalPemasukan - totalPengeluaran)}</td>
              </tr>
            </tbody>
          </table>

          <div style="margin-top: 50px; display: flex; justify-content: space-between; font-size: 11px;">
            <div style="text-align: center; width: 220px;">
              <p>Mengetahui,</p>
              <p style="font-weight: 700; margin-top: 60px;">Ketua RT</p>
              <p style="font-weight: 700; text-decoration: underline; margin-top: 5px;">${ketuaRtName || "___________________"}</p>
            </div>
            <div style="text-align: center; width: 220px;">
              <p>${kota}, ${new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</p>
              <p style="font-weight: 700; margin-top: 60px;">Bendahara RT</p>
              <p style="font-weight: 700; text-decoration: underline; margin-top: 5px;">${bendaharaName || "___________________"}</p>
            </div>
          </div>
        </body>
        </html>
      `;

      const printWindow = window.open("", "_blank");
      if (printWindow) {
        printWindow.document.write(htmlContent);
        printWindow.document.close();
        printWindow.focus();
      }
      setExportOpen(false);
      toast.success("Halaman cetak Rekening Koran dibuka");
    }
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
      {/* Chart: Pemasukan vs Pengeluaran + Export Rekening Koran */}
      <Card className="p-6 rounded-2xl">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <h3 className="font-bold">
            Pemasukan vs Pengeluaran ({filterMonths === 12 ? "1 Tahun" : `${filterMonths} Bulan`})
          </h3>

          <Dialog open={exportOpen} onOpenChange={setExportOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="rounded-xl" disabled={txs.length === 0}>
                <Download className="size-4 mr-1.5" />
                Export Rekening Koran
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-2xl sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>Export Rekening Koran</DialogTitle>
              </DialogHeader>
              <div className="rounded-xl bg-info/10 border border-info/20 px-3 py-2.5 text-xs text-info my-2">
                <b>Info:</b> Laporan Rekening Koran dapat diunduh sebagai file raw CSV or dicetak
                dalam format formulir standar kas RT yang siap cetak / simpan ke PDF.
              </div>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label htmlFor="exportMonthAdmin">Pilih Bulan/Periode</Label>
                  <Select value={exportMonth} onValueChange={setExportMonth}>
                    <SelectTrigger id="exportMonthAdmin" className="rounded-xl mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Periode</SelectItem>
                      {byMonth.map((b) => (
                        <SelectItem key={b.key} value={b.key}>
                          {b.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter className="mt-4 gap-2 flex flex-col sm:flex-row sm:justify-end">
                <Button
                  variant="outline"
                  className="rounded-xl flex-1 sm:flex-initial"
                  onClick={() => exportRekeningKoran("csv")}
                >
                  <Download className="size-4 mr-1.5" />
                  Raw CSV
                </Button>
                <Button
                  className="rounded-xl flex-1 sm:flex-initial bg-primary text-primary-foreground hover:bg-primary/90"
                  onClick={() => exportRekeningKoran("print")}
                >
                  <FileText className="size-4 mr-1.5" />
                  Cetak Laporan RT
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
        <div className="h-72">
          <ResponsiveContainer>
            <BarChart data={[...byMonth].slice(0, filterMonths).reverse()}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="label" stroke="var(--color-muted-foreground)" fontSize={10} />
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
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="masuk"
                name="Pemasukan"
                fill="oklch(0.68 0.15 155)"
                radius={[8, 8, 0, 0]}
              />
              <Bar
                dataKey="keluar"
                name="Pengeluaran"
                fill="oklch(0.62 0.22 25)"
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Table: Laporan Bulanan */}
      <Card className="rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b flex items-center justify-between flex-wrap gap-3">
          <h3 className="font-bold">Laporan Bulanan</h3>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Filter Bulan:</span>
            <Select value={String(filterMonths)} onValueChange={(v) => setFilterMonths(Number(v))}>
              <SelectTrigger className="h-8 w-28 rounded-xl text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 Bulan</SelectItem>
                <SelectItem value="3">3 Bulan</SelectItem>
                <SelectItem value="6">6 Bulan</SelectItem>
                <SelectItem value="12">1 Tahun</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
              <tr>
                <th className="py-3.5 px-4 w-[6%] text-center font-semibold whitespace-nowrap">
                  Id
                </th>
                <th className="py-3.5 px-4 w-[24%] text-left font-semibold">Periode</th>
                <th className="py-3.5 px-4 w-[18%] text-left font-semibold">Jumlah Transaksi</th>
                <th className="py-3.5 px-4 w-[18%] text-left font-semibold">Total Pemasukan</th>
                <th className="py-3.5 px-4 w-[18%] text-left font-semibold">Total Pengeluaran</th>
                <th className="py-3.5 px-6 w-[16%] text-right font-semibold">Saldo Akhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {byMonth.slice(0, filterMonths).map((b, i) => (
                <tr key={i} className="hover:bg-secondary/20 transition-colors">
                  <td className="py-3.5 px-4 text-center font-mono text-xs text-muted-foreground align-middle whitespace-nowrap">
                    {i + 1}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-foreground text-xs align-middle whitespace-nowrap">
                    {b.label}
                  </td>
                  <td className="py-3.5 px-4 text-muted-foreground text-xs align-middle whitespace-nowrap">
                    {b.count} Transaksi
                  </td>
                  <td className="py-3.5 px-4 text-success font-semibold text-xs align-middle whitespace-nowrap">
                    {rupiah(b.masuk)}
                  </td>
                  <td className="py-3.5 px-4 text-destructive font-semibold text-xs align-middle whitespace-nowrap">
                    {rupiah(b.keluar)}
                  </td>
                  <td
                    className={`py-3.5 px-6 text-right font-bold text-xs align-middle whitespace-nowrap ${
                      b.saldo >= 0 ? "text-foreground" : "text-destructive"
                    }`}
                  >
                    {rupiah(b.saldo)}
                  </td>
                </tr>
              ))}
              {byMonth.length === 0 && (
                <tr>
                  <td colSpan={6}>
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

      <RiwayatTransaksiLaporanSection />
    </div>
  );
}

function RiwayatTransaksiLaporanSection() {
  const [typeFilter, setTypeFilter] = useState<"masuk" | "keluar">("masuk");
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [monthOptions, setMonthOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);

  type UnifiedTx = {
    id: string;
    tipe: "masuk" | "keluar";
    tanggal: string;
    username: string;
    jenis: string;
    keterangan: string;
    nominal: number;
    buktiUrl: string | null;
    status: string;
  };

  const [items, setItems] = useState<UnifiedTx[]>([]);

  useEffect(() => {
    const loadMonths = async () => {
      const [{ data: payDates }, { data: finDates }] = await Promise.all([
        supabase.from("payments").select("created_at"),
        supabase.from("expense_requests").select("created_at"),
      ]);
      const months = new Set<string>();
      (payDates ?? []).forEach((p) => {
        if (p.created_at) months.add(p.created_at.substring(0, 7));
      });
      (finDates ?? []).forEach((f) => {
        if (f.created_at) months.add(f.created_at.substring(0, 7));
      });
      setMonthOptions(Array.from(months).sort().reverse());
    };
    void loadMonths();
  }, []);

  const monthLabel = (key: string) => {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleString("id-ID", { month: "long", year: "numeric" });
  };

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      let payQuery = supabase
        .from("payments")
        .select("id,nominal,status,catatan,created_at,user_id,bill_id,bukti_url")
        .order("created_at", { ascending: false });

      let finQuery = supabase
        .from("expense_requests")
        .select("id,title,description,category,amount,status,receipt_url,created_at,requested_by")
        .order("created_at", { ascending: false });

      if (selectedMonth !== "all") {
        const start = `${selectedMonth}-01T00:00:00.000Z`;
        const [year, month] = selectedMonth.split("-").map(Number);
        const nextMonth = month === 12 ? 1 : month + 1;
        const nextYear = month === 12 ? year + 1 : year;
        const end = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00:00.000Z`;

        payQuery = payQuery.gte("created_at", start).lt("created_at", end);
        finQuery = finQuery.gte("created_at", start).lt("created_at", end);
      }

      const [{ data: pays }, { data: reqs }] = await Promise.all([
        typeFilter === "keluar" ? Promise.resolve({ data: [] }) : payQuery,
        typeFilter === "masuk" ? Promise.resolve({ data: [] }) : finQuery,
      ]);

      let masukItems: UnifiedTx[] = [];
      if (pays && pays.length > 0) {
        const userIds = Array.from(new Set(pays.map((p) => p.user_id)));
        const billIds = Array.from(new Set(pays.map((p) => p.bill_id)));
        const [{ data: bills }, { data: profs }] = await Promise.all([
          billIds.length
            ? supabase.from("bills").select("id,judul").in("id", billIds)
            : Promise.resolve({ data: [] }),
          userIds.length
            ? supabase.from("profiles").select("id,nama,blok_rumah").in("id", userIds)
            : Promise.resolve({ data: [] }),
        ]);
        const billMap = new Map((bills ?? []).map((b) => [b.id, b]));
        const profMap = new Map((profs ?? []).map((p) => [p.id, p]));

        masukItems = pays.map((p) => ({
          id: `pay-${p.id}`,
          tipe: "masuk" as const,
          tanggal: p.created_at,
          username: profMap.get(p.user_id)?.nama ?? "Warga",
          jenis: billMap.get(p.bill_id)?.judul ?? "Iuran Warga",
          keterangan: p.catatan || "—",
          nominal: Number(p.nominal),
          buktiUrl: p.bukti_url,
          status: p.status === "lunas" ? "lunas" : "belum_bayar",
        }));
      }

      let keluarItems: UnifiedTx[] = [];
      if (reqs && reqs.length > 0) {
        const userIds = Array.from(new Set(reqs.map((r) => r.requested_by).filter(Boolean)));
        const { data: profs } = userIds.length
          ? await supabase.from("profiles").select("id,nama").in("id", userIds)
          : { data: [] };
        const profMap = new Map((profs ?? []).map((p) => [p.id, p]));

        keluarItems = reqs.map((r) => ({
          id: `exp-${r.id}`,
          tipe: "keluar" as const,
          tanggal: r.created_at,
          username: profMap.get(r.requested_by)?.nama ?? "Bendahara RT",
          jenis: r.category || "Operasional",
          keterangan: r.title || r.description || "—",
          nominal: Number(r.amount),
          buktiUrl: r.receipt_url,
          status: r.status,
        }));
      }

      const combined = [...masukItems, ...keluarItems].sort(
        (a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime(),
      );

      setTotal(combined.length);
      const from = page * PAGE;
      const to = from + PAGE;
      setItems(combined.slice(from, to));
    } catch (err) {
      console.error("Error reloading transactions report:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, typeFilter, page]);

  useEffect(() => {
    void reload();

    const ch = supabase
      .channel("laporan-riwayat-realtime-admin")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        () => void reload(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expense_requests" },
        () => void reload(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(ch);
    };
  }, [typeFilter, selectedMonth, page, reload]);

  return (
    <Card className="rounded-2xl overflow-hidden border mt-6 bg-card">
      <div className="px-6 py-4 border-b flex items-center justify-between flex-wrap gap-3">
        <div>
          <h3 className="font-bold tracking-tight text-base">Riwayat Transaksi Keuangan</h3>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground font-semibold">Tipe:</span>
            <Select
              value={typeFilter}
              onValueChange={(v: "masuk" | "keluar") => {
                setTypeFilter(v);
                setPage(0);
              }}
            >
              <SelectTrigger className="h-8 w-36 rounded-xl text-xs font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="masuk">Pemasukan</SelectItem>
                <SelectItem value="keluar">Pengeluaran</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground font-medium">Bulan:</span>
            <Select
              value={selectedMonth}
              onValueChange={(v) => {
                setSelectedMonth(v);
                setPage(0);
              }}
            >
              <SelectTrigger className="h-8 w-36 rounded-xl text-xs font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Bulan</SelectItem>
                {monthOptions.map((m) => (
                  <SelectItem key={m} value={m}>
                    {monthLabel(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/40">
            <tr>
              <th className="py-3 px-3 w-[6%] text-center font-semibold whitespace-nowrap">Id</th>
              <th className="py-3 px-3 w-[15%] text-left font-semibold">Username</th>
              <th className="py-3 px-3 w-[16%] text-left font-semibold">
                {typeFilter === "keluar" ? "Jenis Pengeluaran" : "Jenis Pemasukan"}
              </th>
              <th className="py-3 px-3 w-[22%] text-left font-semibold">Keterangan</th>
              <th className="py-3 px-3 w-[11%] text-left font-semibold whitespace-nowrap">
                Tanggal
              </th>
              <th className="py-3 px-3 w-[12%] text-right font-semibold whitespace-nowrap">
                Nominal
              </th>
              <th className="py-3 px-3 w-[10%] text-center font-semibold whitespace-nowrap">
                Bukti Pembayaran
              </th>
              <th className="py-3 px-3 w-[8%] text-center font-semibold whitespace-nowrap">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-xs text-muted-foreground">
                  <div className="flex items-center justify-center gap-1.5">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    Memuat transaksi...
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                  <Receipt className="size-8 text-muted-foreground/50 mx-auto mb-2" />
                  <p className="font-semibold text-sm">Belum ada transaksi</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {typeFilter === "masuk"
                      ? "Belum ada transaksi pemasukan iuran."
                      : "Belum ada transaksi pengeluaran kas."}
                  </p>
                </td>
              </tr>
            ) : (
              items.map((it, idx) => (
                <tr key={it.id} className="hover:bg-secondary/30 transition-colors">
                  <td className="py-3 px-3 text-center text-xs font-mono text-muted-foreground align-middle whitespace-nowrap">
                    {page * PAGE + idx + 1}
                  </td>
                  <td className="py-3 px-3 text-left font-semibold text-foreground text-xs align-middle">
                    {it.username}
                  </td>
                  <td className="py-3 px-3 text-left align-middle">
                    <Badge
                      variant="secondary"
                      className="rounded-md text-[10px] uppercase font-bold"
                    >
                      {it.jenis}
                    </Badge>
                  </td>
                  <td className="py-3 px-3 text-left text-muted-foreground text-xs align-middle">
                    <p className="line-clamp-2 leading-relaxed break-words">{it.keterangan}</p>
                  </td>
                  <td className="py-3 px-3 text-left text-muted-foreground text-xs align-middle whitespace-nowrap">
                    {it.tanggal ? formatDDMMYYYY(it.tanggal.split("T")[0]) : "—"}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-bold text-xs whitespace-nowrap align-middle ${
                      it.tipe === "masuk"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-destructive"
                    }`}
                  >
                    {it.tipe === "masuk" ? `+ ${rupiah(it.nominal)}` : `- ${rupiah(it.nominal)}`}
                  </td>
                  <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                    {it.buktiUrl ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[10px] font-semibold gap-1 px-2 rounded-lg text-primary border-primary/30 hover:bg-primary/10"
                        onClick={() => setPreviewReceiptUrl(it.buktiUrl)}
                      >
                        <FileText className="size-3.5" />
                        Lihat Bukti
                      </Button>
                    ) : (
                      <span className="text-muted-foreground text-xs font-normal">—</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                    {it.tipe === "keluar" ? (
                      it.status === "pending" ? (
                        <Badge className="bg-amber-500/10 text-amber-600 border-amber-200 rounded-md text-[9px] uppercase font-bold tracking-wider px-1.5 py-0">
                          Pengajuan
                        </Badge>
                      ) : it.status === "approved" ? (
                        <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200 rounded-md text-[9px] uppercase font-bold tracking-wider px-1.5 py-0">
                          Disetujui
                        </Badge>
                      ) : (
                        <Badge className="bg-rose-500/10 text-rose-600 border-rose-200 rounded-md text-[9px] uppercase font-bold tracking-wider px-1.5 py-0">
                          Ditolak
                        </Badge>
                      )
                    ) : it.status === "lunas" || it.status === "approved" ? (
                      <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200 rounded-md text-[9px] uppercase font-bold tracking-wider px-1.5 py-0">
                        Disetujui
                      </Badge>
                    ) : it.status === "pending" ? (
                      <Badge className="bg-amber-500/10 text-amber-600 border-amber-200 rounded-md text-[9px] uppercase font-bold tracking-wider px-1.5 py-0">
                        Pengajuan
                      </Badge>
                    ) : (
                      <Badge className="bg-rose-500/10 text-rose-600 border-rose-200 rounded-md text-[9px] uppercase font-bold tracking-wider px-1.5 py-0">
                        Ditolak
                      </Badge>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {total > PAGE && (
        <div className="p-4 border-t">
          <Pager page={page} total={total} pageSize={PAGE} onPage={setPage} />
        </div>
      )}
    </Card>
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
      toast.error((error as Error).message);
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
    <Card className="p-6 rounded-2xl border bg-card max-w-2xl">
      <h3 className="font-bold text-lg mb-4">Pengaturan RT</h3>
      <div className="space-y-4">
        <div>
          <Label>Nama RT</Label>
          <Input
            value={namaRt}
            onChange={(e) => setNamaRt(e.target.value)}
            className="mt-1.5 rounded-xl"
            placeholder="RT 008 / RW 001 — Cilandak Timur"
          />
        </div>
        <div>
          <Label>Alamat</Label>
          <Input
            value={alamat}
            onChange={(e) => setAlamat(e.target.value)}
            className="mt-1.5 rounded-xl"
            placeholder="Jl. Lapangan Tembak Marinir"
          />
        </div>
        <div className="border-t pt-4">
          <p className="text-xs font-bold uppercase text-muted-foreground tracking-wider mb-3">
            REKENING KAS RT
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label>Bank</Label>
              <Input
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="mt-1.5 rounded-xl"
                placeholder="DANA / BCA"
              />
            </div>
            <div>
              <Label>No. Rekening</Label>
              <Input
                value={bankNo}
                onChange={(e) => setBankNo(e.target.value)}
                className="mt-1.5 rounded-xl"
                placeholder="0895412007563"
              />
            </div>
            <div>
              <Label>A/N</Label>
              <Input
                value={bankAn}
                onChange={(e) => setBankAn(e.target.value)}
                className="mt-1.5 rounded-xl"
                placeholder="Nama Pemilik"
              />
            </div>
          </div>
        </div>
        <div className="pt-2">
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
      </div>
    </Card>
  );
}

/* ── Combined & new sections per DRAFT revision ─────────────────── */

// ponytail: AdminWargaSection = PersetujuanSection + WargaSection stacked
function AdminWargaSection() {
  const [kkList, setKkList] = useState<KartuKeluargaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [expandedKk, setExpandedKk] = useState<Record<string, boolean>>({});

  // Dialog state: KK
  const [kkModalOpen, setKkModalOpen] = useState(false);
  const [editingKK, setEditingKK] = useState<KartuKeluargaItem | null>(null);
  const [kkForm, setKkForm] = useState({ no_kk: "", kepala_keluarga: "" });
  const [kkBusy, setKkBusy] = useState(false);

  // Dialog state: Member NIK
  const [wargaModalOpen, setWargaModalOpen] = useState(false);
  const [targetKK, setTargetKK] = useState<KartuKeluargaItem | null>(null);
  const [editingWarga, setEditingWarga] = useState<DataWargaItem | null>(null);
  const [wargaForm, setWargaForm] = useState({
    nik: "",
  });
  const [wargaBusy, setWargaBusy] = useState(false);

  // Detail modal state
  const [detailWargaFor, setDetailWargaFor] = useState<DataWargaItem | null>(null);

  // Delete confirmations
  const [deleteKkId, setDeleteKkId] = useState<string | null>(null);
  const [deleteWargaId, setDeleteWargaId] = useState<string | null>(null);

  const reloadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminListKK();
      setKkList(data ?? []);
      const exp: Record<string, boolean> = {};
      (data ?? []).forEach((k) => {
        exp[k.id] = true;
      });
      setExpandedKk(exp);
    } catch (e: unknown) {
      toast.error("Gagal memuat Data Warga", { description: e?.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadData();
  }, [reloadData]);

  const toggleExpand = (id: string) => {
    setExpandedKk((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const submitKK = async (e: React.FormEvent) => {
    e.preventDefault();
    setKkBusy(true);
    try {
      if (editingKK) {
        await adminUpdateKK({
          data: {
            id: editingKK.id,
            no_kk: kkForm.no_kk,
            kepala_keluarga: kkForm.kepala_keluarga,
          },
        });
        toast.success("Data Kartu Keluarga diperbarui");
      } else {
        await adminAddKK({
          data: {
            no_kk: kkForm.no_kk,
            kepala_keluarga: kkForm.kepala_keluarga,
          },
        });
        toast.success("Kartu Keluarga baru berhasil ditambahkan");
      }
      setKkModalOpen(false);
      void reloadData();
    } catch (err: unknown) {
      toast.error((err as Error)?.message || "Gagal menyimpan Kartu Keluarga");
    } finally {
      setKkBusy(false);
    }
  };

  const submitWarga = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetKK && !editingWarga) return;
    setWargaBusy(true);
    try {
      if (editingWarga) {
        await adminUpdateWargaNik({
          data: {
            id: editingWarga.id,
            nik: wargaForm.nik,
          },
        });
        toast.success(`Data NIK ${wargaForm.nik} diperbarui`);
      } else if (targetKK) {
        await adminAddWargaNik({
          data: {
            kk_id: targetKK.id,
            no_kk: targetKK.no_kk,
            nik: wargaForm.nik,
          },
        });
        toast.success(`Anggota NIK ${wargaForm.nik} berhasil ditambahkan ke KK ${targetKK.no_kk}`);
      }
      setWargaModalOpen(false);
      void reloadData();
    } catch (err: unknown) {
      toast.error((err as Error)?.message || "Gagal menyimpan data NIK warga");
    } finally {
      setWargaBusy(false);
    }
  };

  const confirmDeleteKK = async () => {
    if (!deleteKkId) return;
    try {
      await adminDeleteKK({ data: { id: deleteKkId } });
      toast.success("Kartu Keluarga berhasil dihapus");
      setDeleteKkId(null);
      void reloadData();
    } catch (err: unknown) {
      toast.error((err as Error)?.message || "Gagal menghapus Kartu Keluarga");
    }
  };

  const confirmDeleteWarga = async () => {
    if (!deleteWargaId) return;
    try {
      await adminDeleteWargaNik({ data: { id: deleteWargaId } });
      toast.success("Data NIK warga berhasil dihapus");
      setDeleteWargaId(null);
      void reloadData();
    } catch (err: unknown) {
      toast.error((err as Error)?.message || "Gagal menghapus data NIK warga");
    }
  };

  const filteredKK = useMemo(() => {
    if (!search.trim()) return kkList;
    const q = search.toLowerCase();
    return kkList.filter(
      (k) =>
        k.no_kk.toLowerCase().includes(q) ||
        k.kepala_keluarga.toLowerCase().includes(q) ||
        (k.alamat_blok || "").toLowerCase().includes(q) ||
        k.anggota.some(
          (m) =>
            m.nik.toLowerCase().includes(q) ||
            m.nama.toLowerCase().includes(q) ||
            (m.no_hp || "").includes(q),
        ),
    );
  }, [kkList, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Data Warga RT 008/001.</h2>
        </div>
        <Button
          onClick={() => {
            setEditingKK(null);
            setKkForm({ no_kk: "", kepala_keluarga: "" });
            setKkModalOpen(true);
          }}
          className="rounded-xl shrink-0"
        >
          <Plus className="size-4 mr-1.5" /> Tambah Kartu Keluarga (KK)
        </Button>
      </div>

      <div className="relative">
        <Search className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10 h-11 rounded-xl"
        />
      </div>

      {loading ? (
        <CardListSkeleton count={3} />
      ) : filteredKK.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Belum ada data Kartu Keluarga"
          description={
            search
              ? "Tidak ada KK atau NIK yang sesuai pencarian."
              : "Klik 'Tambah Kartu Keluarga (KK)' untuk mendaftarkan data warga RT 008/001."
          }
        />
      ) : (
        <Card className="rounded-2xl border shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3 px-3 w-12 text-center font-semibold">ID</th>
                  <th className="py-3 px-3 font-semibold text-left">NOMOR KK</th>
                  <th className="py-3 px-3 font-semibold text-left">KEPALA KELUARGA</th>
                  <th className="py-3 px-3 font-semibold text-center">JUMLAH ANGGOTA</th>
                  <th className="py-3 px-3 font-semibold text-center">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredKK.map((kk, idx) => {
                  const isExpanded = expandedKk[kk.id] ?? true;
                  return (
                    <Fragment key={kk.id}>
                      <tr
                        className="hover:bg-secondary/20 transition cursor-pointer"
                        onClick={() => toggleExpand(kk.id)}
                      >
                        <td className="py-3 px-3 text-center text-muted-foreground font-medium text-xs align-middle">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-primary text-sm align-middle whitespace-nowrap">
                          {kk.no_kk}
                        </td>
                        <td className="py-3 px-3 font-semibold text-foreground align-middle">
                          {kk.kepala_keluarga}
                        </td>
                        <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                          <Badge variant="outline" className="text-[11px] rounded-lg">
                            {kk.anggota.length} Anggota NIK
                          </Badge>
                        </td>
                        <td
                          className="py-3 px-3 text-center align-middle whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-8 rounded-lg text-xs"
                            onClick={() => {
                              setTargetKK(kk);
                              setEditingWarga(null);
                              setWargaForm({ nik: "" });
                              setWargaModalOpen(true);
                            }}
                          >
                            <Plus className="size-3.5 mr-1" /> Tambah NIK
                          </Button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-secondary/10">
                          <td colSpan={5} className="p-4 border-b">
                            {kk.anggota.length === 0 ? (
                              <p className="text-xs text-muted-foreground text-center py-2 italic">
                                Belum ada NIK anggota keluarga terdaftar di KK ini. Klik "+ Tambah
                                NIK" untuk menambahkan.
                              </p>
                            ) : (
                              <div className="overflow-x-auto rounded-xl border bg-card w-full shadow-xs">
                                <table className="w-full text-xs border-collapse table-fixed">
                                  <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                                    <tr>
                                      <th className="py-2.5 px-3 w-[5%] font-semibold text-center whitespace-nowrap">
                                        ID
                                      </th>
                                      <th className="py-2.5 px-3 w-[30%] font-semibold text-left">
                                        NAMA WARGA
                                      </th>
                                      <th className="py-2.5 px-3 w-[30%] font-semibold text-left">
                                        NIK
                                      </th>
                                      <th className="py-2.5 px-3 w-[25%] font-semibold text-center">
                                        STATUS
                                      </th>
                                      <th className="py-2.5 px-3 w-[10%] font-semibold text-center whitespace-nowrap">
                                        AKSI
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-border/50">
                                    {kk.anggota.map((w, wIdx) => (
                                      <tr key={w.id} className="hover:bg-secondary/20 transition">
                                        <td className="py-2.5 px-3 text-center text-muted-foreground font-mono text-xs align-middle">
                                          {wIdx + 1}
                                        </td>
                                        <td className="py-2.5 px-3 text-left font-semibold text-foreground align-middle text-xs">
                                          {w.nama || "—"}
                                        </td>
                                        <td className="py-2.5 px-3 text-left font-mono font-medium text-xs text-muted-foreground align-middle">
                                          {w.nik}
                                        </td>
                                        <td className="py-2.5 px-3 text-center align-middle">
                                          {w.user_id ? (
                                            <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200 text-[10px] rounded-md">
                                              Terhubung Akun
                                            </Badge>
                                          ) : (
                                            <Badge
                                              variant="outline"
                                              className="text-[10px] text-muted-foreground rounded-md"
                                            >
                                              Siap Login NIK
                                            </Badge>
                                          )}
                                        </td>
                                        <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 w-7 p-0 rounded-lg text-muted-foreground hover:bg-secondary/30"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setDetailWargaFor(w);
                                            }}
                                            title="Lihat Semua Atribut"
                                          >
                                            <Eye className="size-3.5" />
                                          </Button>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modal Add/Edit Kartu Keluarga */}
      <Dialog open={kkModalOpen} onOpenChange={setKkModalOpen}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingKK ? "Edit Kartu Keluarga (KK)" : "Tambah Kartu Keluarga (KK)"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submitKK} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label>Nomor Kartu Keluarga (16 Digit)</Label>
              <Input
                required
                maxLength={16}
                value={kkForm.no_kk}
                onChange={(e) =>
                  setKkForm((f) => ({ ...f, no_kk: e.target.value.replace(/\D/g, "") }))
                }
                className="font-mono rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nama Kepala Keluarga</Label>
              <Input
                required
                value={kkForm.kepala_keluarga}
                onChange={(e) =>
                  setKkForm((f) => ({
                    ...f,
                    kepala_keluarga: e.target.value.replace(/[0-9]/g, ""),
                  }))
                }
                className="rounded-xl"
              />
            </div>
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setKkModalOpen(false)}
                className="rounded-xl"
              >
                Batal
              </Button>
              <Button type="submit" disabled={kkBusy} className="rounded-xl">
                {kkBusy ? "Memproses…" : editingKK ? "Simpan Perubahan" : "Tambah KK"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Add/Edit Member NIK */}
      <Dialog open={wargaModalOpen} onOpenChange={setWargaModalOpen}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingWarga
                ? `Edit Data NIK (${editingWarga.nik})`
                : `Tambah Anggota NIK (KK: ${targetKK?.no_kk})`}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submitWarga} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label>NIK (16 Digit Angka)</Label>
              <Input
                required
                maxLength={16}
                value={wargaForm.nik}
                onChange={(e) =>
                  setWargaForm((f) => ({ ...f, nik: e.target.value.replace(/\D/g, "") }))
                }
                className="font-mono rounded-xl"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                * Warga dapat masuk akun menggunakan NIK dan kata sandi default{" "}
                <code className="bg-secondary px-1 py-0.5 rounded font-mono text-[10px]">
                  Warga_&lt;NIK&gt;_2026
                </code>
              </p>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setWargaModalOpen(false)}
                className="rounded-xl"
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={wargaBusy || wargaForm.nik.length !== 16}
                className="rounded-xl"
              >
                {wargaBusy
                  ? "Memproses…"
                  : editingWarga
                    ? "Simpan Perubahan"
                    : "Tambah Anggota NIK"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Detail Semua Atribut Warga */}
      <Dialog open={!!detailWargaFor} onOpenChange={(o) => !o && setDetailWargaFor(null)}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle>Detail Semua Atribut Warga</DialogTitle>
          </DialogHeader>
          {detailWargaFor && (
            <div className="space-y-4 my-2 text-sm">
              <div className="p-4 rounded-xl bg-secondary/30 border grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2">
                  <p className="text-muted-foreground font-medium">Nama Lengkap (Sesuai KTP)</p>
                  <p className="font-bold text-foreground mt-0.5">{detailWargaFor.nama || "—"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground font-medium">
                    Nomor Induk Kependudukan (NIK)
                  </p>
                  <p className="font-mono font-semibold text-foreground mt-0.5">
                    {detailWargaFor.nik || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground font-medium">Nomor Kartu Keluarga (KK)</p>
                  <p className="font-mono font-semibold text-foreground mt-0.5">
                    {detailWargaFor.no_kk || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground font-medium">Hubungan Keluarga</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {detailWargaFor.hub_keluarga || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground font-medium">Nomor Telepon / WhatsApp</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {detailWargaFor.no_hp || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground font-medium">Nomor Rumah / Blok</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {detailWargaFor.blok_rumah || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground font-medium">Tanggal Lahir</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {detailWargaFor.tanggal_lahir
                      ? formatDDMMYYYY(detailWargaFor.tanggal_lahir)
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground font-medium">Jenis Kelamin</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {detailWargaFor.jenis_kelamin || "—"}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-muted-foreground font-medium">Pekerjaan</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {detailWargaFor.pekerjaan || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground font-medium">Status Tinggal</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {detailWargaFor.status_tinggal || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground font-medium">Status Akun</p>
                  <Badge
                    variant="secondary"
                    className="mt-1 rounded-md uppercase text-[10px] font-bold"
                  >
                    {detailWargaFor.user_id ? "Terhubung Akun" : "Siap Login NIK"}
                  </Badge>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-xl w-full"
              onClick={() => setDetailWargaFor(null)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete KK Confirmation */}
      <AlertDialog open={!!deleteKkId} onOpenChange={() => setDeleteKkId(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Kartu Keluarga (KK)?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini akan menghapus KK beserta seluruh NIK anggota keluarga di dalamnya dari
              Data Warga.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteKK}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Ya, Hapus KK
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete NIK Confirmation */}
      <AlertDialog open={!!deleteWargaId} onOpenChange={() => setDeleteWargaId(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Data NIK Warga?</AlertDialogTitle>
            <AlertDialogDescription>
              Warga dengan NIK ini tidak akan bisa masuk akun lagi sampai didaftarkan kembali oleh
              Ketua RT.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteWarga}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Ya, Hapus NIK
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ponytail: AdminPemasukanSection = TagihanApprovalSection (pemasukan data the admin can manage)
function AdminPemasukanSection() {
  return <TagihanApprovalSection />;
}

// ponytail: AdminPengeluaranSection = AdminExpenseApprovalSection
function AdminPengeluaranSection() {
  return <AdminExpenseApprovalSection />;
}

// LayananAdminSection — admin manages layanan_requests
type LayananRow = {
  id: string;
  jenis_layanan: string;
  keterangan: string | null;
  tanggal?: string | null;
  status: string;
  created_at: string;
  user_id: string;
  profiles: {
    nama: string | null;
    blok_rumah: string | null;
    nik?: string | null;
    no_hp?: string | null;
    no_kk?: string | null;
    tanggal_lahir?: string | null;
    jenis_kelamin?: string | null;
    pekerjaan?: string | null;
    emergency_contact?: string | null;
  } | null;
};

function LayananAdminSection() {
  const { user } = useAuth();
  const [items, setItems] = useState<LayananRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLayanan, setSelectedLayanan] = useState<LayananRow | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    const { data: reqs } = await supabase
      .from("data_warga" as never)
      .select("id,jenis_layanan,keterangan,tanggal,status,created_at,user_id")
      .order("created_at", { ascending: false });
    type ReqItem = Record<string, unknown> & { user_id?: string; nik?: string };
    const reqsList = (reqs ?? []) as ReqItem[];
    const userIds = Array.from(
      new Set(reqsList.map((r) => r.user_id).filter((id): id is string => Boolean(id))),
    );
    const { data: profs } = userIds.length
      ? await supabase
          .from("profiles")
          .select(
            "id,nama,blok_rumah,nik,no_hp,tanggal_lahir,jenis_kelamin,pekerjaan,emergency_contact",
          )
          .in("id", userIds)
      : { data: [] };

    type ProfItem = Record<string, unknown> & { id: string; nik?: string };
    const profsList = (profs ?? []) as ProfItem[];
    const niks = profsList.map((p) => p.nik).filter((nik): nik is string => Boolean(nik));
    const { data: wargaData } = niks.length
      ? await supabase
          .from("data_warga" as never)
          .select("nik,no_kk")
          .in("nik", niks)
      : { data: [] };
    type WargaRecord = Record<string, unknown> & { nik: string; no_kk?: string };
    const kkMap = new Map(((wargaData ?? []) as WargaRecord[]).map((w) => [w.nik, w.no_kk]));

    const profMap = new Map(
      profsList.map((p) => [p.id, { ...p, no_kk: kkMap.get(p.nik ?? "") || "—" }]),
    );
    const merged = reqsList.map((r) => ({
      ...r,
      profiles: profMap.get(r.user_id ?? "") ?? null,
    })) as LayananRow[];
    setItems(merged);
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
    const ch = supabase
      .channel("layanan-admin-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "layanan_requests" },
        () => void reload(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [reload]);

  const updateStatus = async (id: string, status: "disetujui" | "ditolak") => {
    const { error } = await supabase
      .from("data_warga" as never)
      .update({ status, handled_by: user?.id, handled_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      toast.error("Gagal memperbarui status", { description: (error as Error).message });
      return;
    }
    toast.success(
      status === "disetujui"
        ? "Layanan disetujui & ditandatangani digital oleh Pengurus RT"
        : "Layanan telah ditolak",
    );
    setSelectedLayanan(null);
    void reload();
  };

  const statusStyle = (s: string) => {
    if (s === "disetujui") return "bg-emerald-500/10 text-emerald-600 border-emerald-200";
    if (s === "ditolak") return "bg-rose-500/10 text-rose-600 border-rose-200";
    return "bg-amber-500/10 text-amber-600 border-amber-200";
  };

  if (loading) {
    return <CardListSkeleton count={4} />;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Kelola Layanan Warga</h2>
      </div>

      <Card className="rounded-2xl overflow-hidden border">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] table-fixed text-sm">
            <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
              <tr>
                <th className="py-3 px-4 w-[8%] text-center font-semibold">Id</th>
                <th className="py-3 px-4 w-[24%] text-left font-semibold">Jenis Layanan</th>
                <th className="py-3 px-4 w-[38%] text-left font-semibold">Keterangan</th>
                <th className="py-3 px-4 w-[16%] text-center font-semibold whitespace-nowrap">
                  Tanggal
                </th>
                <th className="py-3 px-4 w-[14%] text-center font-semibold whitespace-nowrap">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {items.map((it, idx) => (
                <tr
                  key={it.id}
                  className="hover:bg-secondary/20 transition cursor-pointer"
                  onClick={() => setSelectedLayanan(it)}
                >
                  <td className="py-3 px-4 text-center text-xs font-mono text-muted-foreground align-middle whitespace-nowrap">
                    {idx + 1}
                  </td>
                  <td className="py-3 px-4 text-left align-middle">
                    <p className="font-semibold text-foreground leading-tight text-xs break-words [overflow-wrap:anywhere]">
                      {it.jenis_layanan}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-left text-muted-foreground text-xs align-middle">
                    <p className="line-clamp-2 leading-relaxed break-words [overflow-wrap:anywhere]">
                      {it.keterangan || "-"}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-center text-muted-foreground text-xs align-middle whitespace-nowrap">
                    {it.tanggal
                      ? formatDDMMYYYY(it.tanggal)
                      : it.created_at
                        ? formatDDMMYYYY(it.created_at.split("T")[0])
                        : "-"}
                  </td>
                  <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                    <Badge
                      variant="outline"
                      className={`rounded-md text-[10px] uppercase font-bold border px-2 py-0.5 ${statusStyle(it.status)}`}
                    >
                      {it.status}
                    </Badge>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12">
                    <EmptyState
                      icon={ClipboardList}
                      title="Belum ada pengajuan layanan"
                      description="Pengajuan layanan dari warga akan muncul di sini."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Admin Approval & Digital Signature Modal */}
      <Dialog open={!!selectedLayanan} onOpenChange={(o) => !o && setSelectedLayanan(null)}>
        <DialogContent className="rounded-2xl max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="flex flex-row items-center justify-between pb-2 border-b">
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <ClipboardList className="size-5 text-primary" />
              Persetujuan & Tanda Tangan Digital Surat RT
            </DialogTitle>
          </DialogHeader>

          {selectedLayanan && (
            <div className="space-y-6 pt-2">
              {/* Status Banner */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/30 border">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground font-medium">
                    Status Pengajuan:
                  </span>
                  <Badge
                    variant="outline"
                    className={`rounded-md text-[10px] uppercase font-bold border px-2.5 py-0.5 ${statusStyle(selectedLayanan.status)}`}
                  >
                    {selectedLayanan.status}
                  </Badge>
                </div>
                <span className="text-xs text-muted-foreground">
                  Diajukan: {formatDDMMYYYY(selectedLayanan.created_at.split("T")[0])}
                </span>
              </div>

              {/* Document Preview */}
              <div className="p-6 rounded-2xl border bg-card space-y-6 shadow-sm relative overflow-hidden">
                <div className="text-center border-b-2 border-foreground pb-4 space-y-1">
                  <h3 className="font-extrabold text-lg uppercase tracking-wider text-foreground">
                    PENGURUS RT 008 / RW 001
                  </h3>
                  <p className="text-xs font-semibold uppercase text-muted-foreground tracking-wide">
                    KELURAHAN CILANDAK • KECAMATAN PASAR MINGGU • KOTA JAKARTA SELATAN
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Alamat: Jl. Lapangan Tembak Marinir RT 008/001 | Email: ketuart@wargaconnect.id
                  </p>
                </div>

                <div className="text-center space-y-0.5">
                  <h4 className="font-bold text-base underline uppercase tracking-tight text-foreground">
                    SURAT PENGANTAR RT
                  </h4>
                  <p className="text-xs text-muted-foreground font-mono">
                    ID Dokumen: {selectedLayanan.id}
                  </p>
                </div>

                <div className="text-sm space-y-4 leading-relaxed text-foreground/90">
                  <p>
                    Yang bertanda tangan di bawah ini Pengurus RT 008 / RW 001, Kelurahan Cilandak,
                    Kecamatan Pasar Minggu, menerangkan bahwa:
                  </p>

                  <div className="grid grid-cols-[auto_1fr] gap-y-2 gap-x-3 text-xs bg-secondary/20 p-4 rounded-xl border font-mono">
                    <span className="text-muted-foreground font-sans">
                      Nama Pemohon (Sesuai KTP)
                    </span>
                    <span className="font-semibold text-foreground">
                      : {selectedLayanan.profiles?.nama || "—"}
                    </span>

                    <span className="text-muted-foreground font-sans">
                      Nomor Induk Kependudukan (NIK)
                    </span>
                    <span className="font-semibold text-foreground">
                      : {selectedLayanan.profiles?.nik || "—"}
                    </span>

                    <span className="text-muted-foreground font-sans">
                      Nomor Kartu Keluarga (KK)
                    </span>
                    <span className="font-semibold text-foreground">
                      : {selectedLayanan.profiles?.no_kk || "—"}
                    </span>

                    <span className="text-muted-foreground font-sans">
                      Nomor Telepon / WhatsApp
                    </span>
                    <span className="font-semibold text-foreground">
                      : {selectedLayanan.profiles?.no_hp || "—"}
                    </span>

                    <span className="text-muted-foreground font-sans">Nomor Rumah</span>
                    <span className="font-semibold text-foreground">
                      :{" "}
                      {selectedLayanan.profiles?.blok_rumah
                        ? `Blok ${selectedLayanan.profiles.blok_rumah}, RT 008/001`
                        : "—"}
                    </span>

                    <span className="text-muted-foreground font-sans">Tanggal Lahir</span>
                    <span className="font-semibold text-foreground">
                      :{" "}
                      {selectedLayanan.profiles?.tanggal_lahir
                        ? formatDDMMYYYY(selectedLayanan.profiles.tanggal_lahir)
                        : "—"}
                    </span>

                    <span className="text-muted-foreground font-sans">Jenis Kelamin</span>
                    <span className="font-semibold text-foreground">
                      : {selectedLayanan.profiles?.jenis_kelamin || "—"}
                    </span>

                    <span className="text-muted-foreground font-sans">Pekerjaan</span>
                    <span className="font-semibold text-foreground">
                      : {selectedLayanan.profiles?.pekerjaan || "—"}
                    </span>

                    <span className="text-muted-foreground font-sans">Kontak Darurat</span>
                    <span className="font-semibold text-foreground">
                      : {selectedLayanan.profiles?.emergency_contact || "—"}
                    </span>
                  </div>

                  <p>
                    Bahwa nama yang bersangkutan di atas adalah benar warga RT 008/001 dan memohon
                    Surat Pengantar untuk keperluan:
                  </p>

                  <div className="p-3.5 rounded-xl bg-secondary/30 border border-border space-y-1">
                    <p className="font-bold text-foreground text-xs uppercase tracking-wide">
                      {selectedLayanan.jenis_layanan}
                    </p>
                    <p className="text-xs text-foreground/90 break-words [overflow-wrap:anywhere]">
                      {selectedLayanan.keterangan || "Layanan administrasi lingkungan RT 008/001"}
                    </p>
                  </div>
                </div>

                {/* Digital Stamp Area */}
                <div className="pt-4 border-t flex items-end justify-between">
                  <div className="space-y-1 text-[10px] text-muted-foreground">
                    <div className="flex items-center gap-1 text-foreground/80 font-semibold">
                      <CheckCircle2 className="size-3.5 text-foreground" /> Terverifikasi Digital
                      Pengurus RT
                    </div>
                    <p className="font-mono">ID Dokumen: {selectedLayanan.id}</p>
                  </div>

                  <div className="text-center space-y-2 min-w-[180px]">
                    <p className="text-xs text-muted-foreground">
                      Jakarta, {formatDDMMYYYY(selectedLayanan.created_at.split("T")[0])}
                    </p>
                    <p className="text-xs font-semibold text-foreground">Ketua RT 008 / RW 001</p>

                    {selectedLayanan.status === "disetujui" ? (
                      <div className="my-1 flex justify-center items-center h-14">
                        <img
                          src="/ttd_rt.png"
                          alt="Tanda Tangan RT"
                          className="h-12 object-contain mx-auto"
                        />
                      </div>
                    ) : (
                      <div className="my-1 p-2 rounded-xl bg-secondary/30 border border-border text-muted-foreground text-center text-[10px] italic">
                        (Draf Menunggu Tanda Tangan RT)
                      </div>
                    )}

                    <p className="text-xs font-bold underline text-foreground">Bpk. Budi Santoso</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex items-center justify-between gap-2 mt-4 pt-2 border-t">
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => setSelectedLayanan(null)}
            >
              Tutup
            </Button>
            {selectedLayanan?.status === "menunggu" && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="rounded-xl text-rose-600 hover:bg-rose-50 border-rose-200"
                  onClick={() => updateStatus(selectedLayanan.id, "ditolak")}
                >
                  <X className="size-3.5 mr-1" /> Tolak
                </Button>
                <Button
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => updateStatus(selectedLayanan.id, "disetujui")}
                >
                  <CheckCircle2 className="size-3.5 mr-1" /> Setujui & Tanda Tangan
                </Button>
              </div>
            )}
            {selectedLayanan?.status === "disetujui" && (
              <Button
                className="rounded-xl"
                onClick={() =>
                  printSuratPengantar({
                    id: selectedLayanan.id,
                    nama: selectedLayanan.profiles?.nama,
                    nik: selectedLayanan.profiles?.nik,
                    no_kk: selectedLayanan.profiles?.no_kk,
                    no_hp: selectedLayanan.profiles?.no_hp,
                    blok_rumah: selectedLayanan.profiles?.blok_rumah,
                    tanggal_lahir: selectedLayanan.profiles?.tanggal_lahir,
                    jenis_kelamin: selectedLayanan.profiles?.jenis_kelamin,
                    pekerjaan: selectedLayanan.profiles?.pekerjaan,
                    emergency_contact: selectedLayanan.profiles?.emergency_contact,
                    jenis_layanan: selectedLayanan.jenis_layanan,
                    keterangan: selectedLayanan.keterangan,
                    created_at: selectedLayanan.created_at,
                    status: selectedLayanan.status,
                  })
                }
              >
                <Printer className="size-4 mr-1.5" /> Unduh / Cetak Surat
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
