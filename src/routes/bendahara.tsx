import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  DialogTrigger,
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
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { RequireRole } from "@/components/require-role";
import { AppShell, type NavItem } from "@/components/app-shell";
import {
  rupiah,
  tanggalSingkat,
  waktuRelatif,
  exportCsv,
  formatRibuan,
  parseRibuan,
  formatDDMMYYYY,
} from "@/lib/format";
import { DatePickerDDMMYYYY } from "@/components/date-picker-ddmmyyyy";
import { calculateTotalUnpaid, calculateTotalPaid } from "@/lib/bills";
import { verifyPayment } from "@/lib/payments";
import { getRtStaffNames, getRtWargaList } from "@/lib/admin-users.functions";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  PieChart as PieIcon,
  Home,
  LayoutDashboard,
  FileBarChart,
  Plus,
  CheckCircle2,
  X,
  Eye,
  Loader2,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowDownRight,
  Banknote,
  FileText,
  Trash2,
  Pencil,
  AlertTriangle,
  Download,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Activity,
} from "lucide-react";
import { toast } from "sonner";
import {
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
} from "recharts";
import { BendaharaExpenseSection } from "@/components/expense-approvals";
import { StatCardsSkeleton, ChartSkeleton, CardListSkeleton } from "@/components/loading-skeletons";
import { EmptyState } from "@/components/empty-state";

export const Route = createFileRoute("/bendahara")({
  head: () => ({
    meta: [
      { title: "Bendahara RT 008/001 — WargaConnect" },
      {
        name: "description",
        content: "Pusat keuangan RT: kas, pemasukan, pengeluaran, dan verifikasi pembayaran.",
      },
    ],
  }),
  component: () => (
    <RequireRole allow={["bendahara", "superadmin"]}>
      <BendaharaApp />
    </RequireRole>
  ),
  errorComponent: ({ error, reset }) => (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <div className="size-14 rounded-2xl bg-destructive/10 text-destructive mx-auto flex items-center justify-center mb-4">
          <AlertTriangle className="size-6" />
        </div>
        <h2 className="text-lg font-semibold">Gagal memuat halaman Bendahara</h2>
        <p className="text-sm text-muted-foreground mt-1">{(error as Error).message}</p>
        <Button className="mt-4 rounded-xl" onClick={reset}>
          Coba Lagi
        </Button>
      </div>
    </div>
  ),
});

type Section = "beranda" | "pemasukan" | "pengeluaran" | "laporan";

function BendaharaApp() {
  const { profile } = useAuth();
  const [section, setSection] = useState<Section>("beranda");
  const [pendingPayments, setPendingPayments] = useState(0);

  useEffect(() => {
    const load = async () => {
      const [{ count: payCount }] = await Promise.all([
        supabase
          .from("payments")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
      ]);
      setPendingPayments(payCount ?? 0);
    };
    void load();
    const ch = supabase
      .channel("bendahara-badges")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        () => void load(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "bills" }, () => void load())
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, []);

  const nav: NavItem[] = [
    { key: "beranda", label: "Beranda", icon: LayoutDashboard },
    { key: "pemasukan", label: "Pemasukan", icon: ArrowDownLeft, badge: pendingPayments },
    { key: "pengeluaran", label: "Pengeluaran", icon: ArrowUpRight },
    { key: "laporan", label: "Laporan Keuangan", icon: FileBarChart },
  ];

  return (
    <AppShell
      role="bendahara"
      roleLabel="Bendahara RT 008/001"
      accentColor="bg-success"
      nav={nav}
      activeKey={section}
      onNavChange={(k) => setSection(k as Section)}
    >
      {section === "beranda" && <RingkasanSection />}
      {section === "pemasukan" && <PemasukanSection />}
      {section === "pengeluaran" && <PengeluaranSection />}
      {section === "laporan" && <LaporanSection />}
    </AppShell>
  );
}

type Tx = {
  id: string;
  tipe: "masuk" | "keluar";
  kategori: string;
  nominal: number;
  tanggal: string;
  deskripsi: string | null;
  judul?: string;
  descriptionDetail?: string;
};

function useTransactions() {
  const [txs, setTxs] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = async () => {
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
          descriptionDetail: req ? req.description || "—" : t.deskripsi || "—",
        };
      });
    }
    setTxs(mappedTxs);
    setLoading(false);
  };
  useEffect(() => {
    void reload();
  }, []);
  return { txs, loading, reload };
}

function RingkasanSection() {
  const { txs, loading } = useTransactions();
  const [selectedMonth, setSelectedMonth] = useState<string>("all");

  const masuk = txs.filter((t) => t.tipe === "masuk").reduce((s, t) => s + Number(t.nominal), 0);
  const keluar = txs.filter((t) => t.tipe === "keluar").reduce((s, t) => s + Number(t.nominal), 0);
  const saldo = masuk - keluar;

  const namaBulan = new Date().toLocaleString("id-ID", { month: "long" });

  const thisMonthStart = new Date();
  thisMonthStart.setDate(1);
  thisMonthStart.setHours(0, 0, 0, 0);

  const txsBulan = txs.filter((t) => new Date(t.tanggal) >= thisMonthStart);
  const masukBulan = txsBulan
    .filter((t) => t.tipe === "masuk")
    .reduce((s, t) => s + Number(t.nominal), 0);
  const keluarBulan = txsBulan
    .filter((t) => t.tipe === "keluar")
    .reduce((s, t) => s + Number(t.nominal), 0);

  const masukBulanCount = txsBulan.filter((t) => t.tipe === "masuk").length;
  const keluarBulanCount = txsBulan.filter((t) => t.tipe === "keluar").length;
  const transaksiBulanCount = txsBulan.length;

  const monthOptions = useMemo(() => {
    const months = new Set<string>();
    txs.forEach((t) => {
      const d = new Date(t.tanggal);
      months.add(`${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`);
    });
    return Array.from(months).sort().reverse();
  }, [txs]);

  const monthLabel = (key: string) => {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m, 1).toLocaleString("id-ID", { month: "long", year: "numeric" });
  };

  const trend = useMemo(() => {
    const map = new Map<string, { masuk: number; keluar: number }>();
    txs.forEach((t) => {
      const d = new Date(t.tanggal);
      const k = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
      const cur = map.get(k) ?? { masuk: 0, keluar: 0 };
      if (t.tipe === "masuk") cur.masuk += Number(t.nominal);
      else cur.keluar += Number(t.nominal);
      map.set(k, cur);
    });
    let entries = Array.from(map.entries()).sort();
    if (selectedMonth !== "all") {
      entries = entries.filter(([k]) => k === selectedMonth);
    } else {
      entries = entries.slice(-6);
    }
    return entries.map(([k, v]) => {
      const [y, m] = k.split("-").map(Number);
      return {
        label: new Date(y, m, 1).toLocaleString("id-ID", { month: "short", year: "2-digit" }),
        ...v,
      };
    });
  }, [txs, selectedMonth]);

  if (loading) {
    return (
      <div className="space-y-6">
        <StatCardsSkeleton />
        <ChartSkeleton height="h-72" />
        <CardListSkeleton count={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 rounded-2xl bg-foreground text-background relative overflow-hidden hover:shadow-md hover:scale-[1.01] transition-all duration-200 cursor-default">
          <div className="absolute -top-12 -right-12 size-36 rounded-full bg-success/20 blur-2xl" />
          <div className="flex items-center justify-between relative">
            <p className="text-[10px] uppercase tracking-wider opacity-70 font-bold">
              Total Saldo Kas RT 008/001
            </p>
            <div className="size-8 rounded-lg bg-background/10 text-background flex items-center justify-center">
              <Wallet className="size-4" />
            </div>
          </div>
          <p className="text-3xl font-extrabold mt-3 tracking-tight relative">{rupiah(saldo)}</p>
        </Card>
        <Card className="p-5 rounded-2xl border hover:shadow-md hover:scale-[1.01] transition-all duration-200 cursor-default">
          <div className="flex items-center justify-between">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
              Pemasukan Bulan {namaBulan} 2026
            </p>
            <div className="size-8 rounded-lg bg-success/10 text-success flex items-center justify-center">
              <ArrowDownLeft className="size-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold mt-3 text-success tracking-tight">
            {rupiah(masukBulan)}
          </p>
        </Card>
        <Card className="p-5 rounded-2xl border hover:shadow-md hover:scale-[1.01] transition-all duration-200 cursor-default">
          <div className="flex items-center justify-between">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
              Pengeluaran Bulan {namaBulan} 2026
            </p>
            <div className="size-8 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center">
              <ArrowUpRight className="size-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold mt-3 text-destructive tracking-tight">
            {rupiah(keluarBulan)}
          </p>
        </Card>
        <Card className="p-5 rounded-2xl border hover:shadow-md hover:scale-[1.01] transition-all duration-200 cursor-default">
          <div className="flex items-center justify-between">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
              Total Transaksi Bulan {namaBulan} 2026
            </p>
            <div className="size-8 rounded-lg bg-info/10 text-info flex items-center justify-center">
              <TrendingUp className="size-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold mt-3 tracking-tight">{transaksiBulanCount}</p>
        </Card>
      </div>

      <Card className="p-6 rounded-2xl">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div>
            <h3 className="font-bold tracking-tight">Kas Bulanan RT 008/001</h3>
            <p className="text-[11px] text-muted-foreground">Iuran warga yang masuk</p>
          </div>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="text-xs border rounded-lg px-2 py-1.5 bg-background text-foreground"
          >
            <option value="all">6 Bulan Terakhir</option>
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="h-72">
          {trend.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
              Belum ada data kas.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend}>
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
          )}
        </div>
      </Card>

      <div className="border-t pt-6">
        <VerifikasiSection />
      </div>
    </div>
  );
}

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

function VerifikasiSection() {
  const { user } = useAuth();
  type Item = {
    id: string;
    nominal: number;
    status: string;
    bukti_url: string | null;
    catatan: string | null;
    created_at: string;
    user_id: string;
    bill_id: string;
    bills: { judul: string | null } | null;
    profiles: { nama: string | null; blok_rumah: string | null } | null;
  };
  const [items, setItems] = useState<Item[]>([]);
  const [signed, setSigned] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState<"pending" | "riwayat">("pending");
  const [page, setPage] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [riwayatCount, setRiwayatCount] = useState(0);

  const reload = async () => {
    const from = page * PAGE,
      to = from + PAGE - 1;
    // Hitungan penuh per tab (akurat terhadap seluruh dataset, bukan halaman terlihat).
    const [{ count: pc }, { count: rc }] = await Promise.all([
      supabase
        .from("payments")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      supabase
        .from("payments")
        .select("id", { count: "exact", head: true })
        .neq("status", "pending"),
    ]);
    setPendingCount(pc ?? 0);
    setRiwayatCount(rc ?? 0);
    // ponytail: split into plain queries to avoid embedded join RLS issues
    const payQuery = supabase
      .from("payments")
      .select("id,nominal,status,bukti_url,catatan,created_at,user_id,bill_id")
      .order("created_at", { ascending: false });
    const { data: pays } = await (
      tab === "pending" ? payQuery.eq("status", "pending") : payQuery.neq("status", "pending")
    ).range(from, to);
    // Ambil hanya profiles/bills yang direferensikan halaman ini (filter selektif, bukan fetch-all).
    const userIds = Array.from(new Set((pays ?? []).map((p: { user_id: string }) => p.user_id)));
    const billIds = Array.from(new Set((pays ?? []).map((p: { bill_id: string }) => p.bill_id)));
    const [{ data: bills }, { data: profs }] = await Promise.all([
      billIds.length
        ? supabase.from("bills").select("id,judul").in("id", billIds)
        : Promise.resolve({ data: [] }),
      userIds.length
        ? supabase.from("profiles").select("id,nama,blok_rumah").in("id", userIds)
        : Promise.resolve({ data: [] }),
    ]);
    const billMap = new Map((bills ?? []).map((b: { id: string; judul: string }) => [b.id, b]));
    const profMap = new Map(
      (profs ?? []).map((p: { id: string; nama: string; blok_rumah: string | null }) => [p.id, p]),
    );
    const merged = (pays ?? []).map(
      (p: {
        id: string;
        nominal: number;
        status: string;
        bukti_url: string | null;
        catatan: string | null;
        created_at: string;
        user_id: string;
        bill_id: string;
      }) => ({
        ...p,
        bills: billMap.get(p.bill_id) ?? null,
        profiles: profMap.get(p.user_id) ?? null,
      }),
    ) as Item[];
    setItems(merged);
  };
  useEffect(() => {
    void reload();
    const ch = supabase
      .channel("bendahara-payments")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        () => void reload(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page]);

  const sign = async (path: string) => {
    if (signed[path]) return;
    const { data } = await supabase.storage.from("bukti-pembayaran").createSignedUrl(path, 600);
    if (data?.signedUrl) setSigned((p) => ({ ...p, [path]: data.signedUrl }));
  };

  const verify = async (it: Item, accept: boolean) => {
    const { ok, error } = await verifyPayment({ payment: it, accept, actorId: user?.id });
    if (!ok) {
      toast.error(error ?? "Gagal memverifikasi pembayaran");
      return;
    }
    toast.success(accept ? "Pembayaran disetujui" : "Pembayaran ditolak");
    void reload();
  };

  return (
    <Card className="p-6 rounded-2xl">
      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as "pending" | "riwayat");
          setPage(0);
        }}
      >
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div>
            <h3 className="font-bold tracking-tight">Verifikasi Pembayaran</h3>
          </div>
          <TabsList className="rounded-xl">
            <TabsTrigger value="pending" className="rounded-lg">
              Menunggu ({pendingCount})
            </TabsTrigger>
            <TabsTrigger value="riwayat" className="rounded-lg">
              Riwayat ({riwayatCount})
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value={tab} className="mt-0">
          <div className="overflow-x-auto border rounded-xl bg-card">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3 px-4 w-12 text-center font-semibold">Id</th>
                  <th className="py-3 px-4 font-semibold">Warga</th>
                  <th className="py-3 px-4 font-semibold">Tagihan</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Tanggal</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Nominal</th>
                  <th className="py-3 px-4 text-center font-semibold whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((it, idx) => (
                  <tr key={it.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="py-3 px-4 text-center text-muted-foreground font-mono text-xs align-middle">
                      {page * PAGE + idx + 1}
                    </td>
                    <td className="py-3 px-4 align-middle">
                      <span className="font-semibold text-foreground text-xs">
                        {it.profiles?.nama || "—"}
                      </span>
                    </td>
                    <td
                      className="py-3 px-4 text-muted-foreground max-w-[200px] truncate"
                      title={it.bills?.judul || ""}
                    >
                      {it.bills?.judul || "—"}
                    </td>
                    <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                      {tanggalSingkat(it.created_at)}
                    </td>
                    <td className="py-3 px-4 font-bold">{rupiah(Number(it.nominal))}</td>
                    <td className="py-3 px-4 text-center">
                      {it.status === "pending" ? (
                        <div className="flex items-center justify-center gap-1.5">
                          {it.bukti_url && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-lg px-2 text-xs"
                              onClick={async () => {
                                if (it.bukti_url) {
                                  await sign(it.bukti_url);
                                }
                                setOpenId(it.id);
                              }}
                            >
                              <Eye className="size-3.5 mr-1" />
                              Bukti
                            </Button>
                          )}
                          <Button
                            size="sm"
                            className="h-8 rounded-lg px-2 text-xs bg-success text-success-foreground hover:bg-success/90"
                            onClick={() => verify(it, true)}
                          >
                            <CheckCircle2 className="size-3.5 mr-1" />
                            Setujui
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-lg px-2 text-xs border-destructive text-destructive hover:bg-destructive/10"
                            onClick={() => verify(it, false)}
                          >
                            <X className="size-3.5 mr-1" />
                            Tolak
                          </Button>
                        </div>
                      ) : (
                        <Badge
                          variant="outline"
                          className={`rounded-md text-[10px] uppercase font-bold px-2 py-0.5 ${
                            it.status === "lunas" || it.status === "approved"
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-200"
                              : it.status === "pending"
                                ? "bg-amber-500/10 text-amber-600 border-amber-200"
                                : "bg-rose-500/10 text-rose-600 border-rose-200"
                          }`}
                        >
                          {it.status === "lunas" || it.status === "approved"
                            ? "Disetujui"
                            : it.status === "pending"
                              ? "Pengajuan"
                              : "Ditolak"}
                        </Badge>
                      )}

                      {/* Dialog for Bukti Pembayaran */}
                      <Dialog open={openId === it.id} onOpenChange={(o) => !o && setOpenId(null)}>
                        <DialogContent className="rounded-2xl max-w-lg">
                          <DialogHeader>
                            <DialogTitle>Bukti Pembayaran</DialogTitle>
                          </DialogHeader>
                          {it.bukti_url && signed[it.bukti_url] ? (
                            <img
                              src={signed[it.bukti_url]}
                              alt="bukti"
                              className="rounded-xl w-full max-h-[400px] object-contain"
                            />
                          ) : (
                            <p className="text-sm text-muted-foreground">Memuat…</p>
                          )}
                          {it.catatan && (
                            <p className="text-sm mt-2 text-left">
                              <b>Catatan:</b> {it.catatan}
                            </p>
                          )}
                        </DialogContent>
                      </Dialog>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                      {tab === "pending"
                        ? "Tidak ada pembayaran menunggu."
                        : "Belum ada riwayat verifikasi."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>
      <div className="mt-4">
        <Pager
          page={page}
          total={tab === "pending" ? pendingCount : riwayatCount}
          pageSize={PAGE}
          onPage={setPage}
        />
      </div>
    </Card>
  );
}

function TransaksiSection() {
  const [txs, setTxs] = useState<Tx[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  const reload = async () => {
    const from = page * PAGE,
      to = from + PAGE - 1;
    // Hitungan penuh sesuai filter (akurat terhadap seluruh dataset).
    const countQuery = supabase
      .from("finance_transactions")
      .select("id", { count: "exact", head: true })
      .eq("tipe", "keluar");
    const { count } = await countQuery;
    setTotal(count ?? 0);

    const dataQuery = supabase
      .from("finance_transactions")
      .select("id,tipe,kategori,nominal,tanggal,deskripsi")
      .eq("tipe", "keluar")
      .order("tanggal", { ascending: false });
    const { data: txData } = await dataQuery.range(from, to);

    // ponytail: fetch matching expense requests in a separate query to avoid embedded join RLS issues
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
          descriptionDetail: req ? req.description || "—" : t.deskripsi || "—",
        };
      });
    }
    setTxs(mappedTxs);
  };

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/40">
            <tr>
              <th className="py-3 px-4 w-12 text-center">No</th>
              <th className="py-3 px-4">Tanggal</th>
              <th className="py-3 px-4">Judul</th>
              <th className="py-3 px-4">Kategori</th>
              <th className="py-3 px-4">Deskripsi</th>
              <th className="py-3 px-4 text-center">Tipe</th>
              <th className="py-3 px-4 text-right pr-4">Nominal</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {txs.map((t, idx) => (
              <tr key={t.id} className="hover:bg-secondary/30">
                <td className="py-3 px-4 text-center text-muted-foreground font-medium">
                  {page * PAGE + idx + 1}
                </td>
                <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                  {tanggalSingkat(t.tanggal)}
                </td>
                <td className="py-3 px-4 font-bold text-foreground">{t.judul}</td>
                <td className="py-3 px-4">
                  <Badge variant="secondary" className="rounded-md text-[10px]">
                    {t.kategori}
                  </Badge>
                </td>
                <td className="py-3 px-4 text-muted-foreground max-w-md truncate">
                  {t.descriptionDetail}
                </td>
                <td className="py-3 px-4 text-center">
                  <Badge className="rounded-md uppercase text-[10px] bg-destructive/10 text-destructive border-transparent hover:bg-destructive/15">
                    Keluar
                  </Badge>
                </td>
                <td className="py-3 px-4 text-right pr-4 font-bold text-destructive whitespace-nowrap">
                  - {rupiah(Number(t.nominal))}
                </td>
              </tr>
            ))}
            {txs.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <EmptyState
                    icon={Banknote}
                    title="Tidak ada transaksi pengeluaran"
                    description="Transaksi pengeluaran akan muncul di sini."
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <Pager page={page} total={total} pageSize={PAGE} onPage={setPage} />
    </div>
  );
}

function LaporanSection() {
  const { txs } = useTransactions();
  const [exportOpen, setExportOpen] = useState(false);
  const [exportMonth, setExportMonth] = useState("all");
  const [rtInfo, setRtInfo] = useState<Record<string, string> | null>(null);
  const [ketuaRtName, setKetuaRtName] = useState<string>("");
  const [bendaharaName, setBendaharaName] = useState<string>("");
  const [filterMonths, setFilterMonths] = useState<number>(6);

  useEffect(() => {
    const fetchRtInfo = async () => {
      const { data: settingsData } = await supabase
        .from("settings")
        .select("*")
        .eq("key", "rt_info")
        .maybeSingle();
      if (settingsData) {
        setRtInfo(settingsData.value);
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

  return (
    <div className="space-y-6">
      <Card className="p-6 rounded-2xl">
        <div className="flex items-center justify-between mb-4">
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
                  <Label htmlFor="exportMonth">Pilih Bulan/Periode</Label>
                  <Select value={exportMonth} onValueChange={setExportMonth}>
                    <SelectTrigger id="exportMonth" className="rounded-xl mt-1">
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

// ============== TAGIHAN (Bills CRUD) ==============
export type BillRow = {
  id: string;
  judul: string;
  deskripsi: string | null;
  nominal: number;
  periode: string | null;
  due_date: string | null;
  target_user_id: string | null;
  status: string;
  created_at: string;
};
export type WargaRow = { id: string; nama: string; blok_rumah: string | null };
type PaymentRow = {
  id: string;
  bill_id: string;
  user_id: string;
  nominal?: number;
  status: string;
  bukti_url: string | null;
  created_at: string;
};

function TagihanSection() {
  const [bills, setBills] = useState<BillRow[]>([]);
  const [paymentsList, setPaymentsList] = useState<PaymentRow[]>([]);
  const [paymentMap, setPaymentMap] = useState<
    Map<string, { lunas: number; pending: number; total: number }>
  >(new Map());
  const [wargaList, setWargaList] = useState<WargaRow[]>([]);
  const [open, setOpen] = useState(false);
  const [editFor, setEditFor] = useState<BillRow | null>(null);
  const [deleteFor, setDeleteFor] = useState<BillRow | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [infoFor, setInfoFor] = useState<BillRow | null>(null);
  const [previewBuktiUrl, setPreviewBuktiUrl] = useState<string | null>(null);
  const [signedPreviewUrl, setSignedPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!previewBuktiUrl) {
      setSignedPreviewUrl(null);
      return;
    }
    let active = true;
    void supabase.storage
      .from("bukti-pembayaran")
      .createSignedUrl(previewBuktiUrl, 600)
      .then(({ data }) => {
        if (active && data?.signedUrl) {
          setSignedPreviewUrl(data.signedUrl);
        }
      });
    return () => {
      active = false;
    };
  }, [previewBuktiUrl]);

  const reload = async () => {
    const [{ data: bs }, { data: ps }, wargaRes] = await Promise.all([
      supabase
        .from("bills")
        .select("id,judul,deskripsi,nominal,periode,due_date,target_user_id,status,created_at")
        .order("due_date", { ascending: true }),
      supabase.from("payments").select("id,bill_id,user_id,nominal,status,bukti_url,created_at"),
      getRtWargaList(),
    ]);
    setBills((bs ?? []) as unknown as BillRow[]);
    setPaymentsList((ps ?? []) as PaymentRow[]);
    setWargaList((wargaRes ?? []) as WargaRow[]);
    const map = new Map<string, { lunas: number; pending: number; total: number }>();
    (ps ?? []).forEach((p: { bill_id: string; status: string }) => {
      const cur = map.get(p.bill_id) ?? { lunas: 0, pending: 0, total: 0 };
      cur.total += 1;
      if (p.status === "lunas") cur.lunas += 1;
      if (p.status === "pending") cur.pending += 1;
      map.set(p.bill_id, cur);
    });
    setPaymentMap(map);
  };
  useEffect(() => {
    void reload();
    const ch = supabase
      .channel("bendahara-bills")
      .on("postgres_changes", { event: "*", schema: "public", table: "bills" }, () => void reload())
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        () => void reload(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, []);

  const remove = async (b: BillRow) => {
    // delete referenced payments first since schema uses ON DELETE RESTRICT
    const { error: payErr } = await supabase.from("payments").delete().eq("bill_id", b.id);
    if (payErr) {
      toast.error(`Gagal menghapus pembayaran terkait: ${payErr.message}`);
      return;
    }

    const { data, error } = await supabase.from("bills").delete().eq("id", b.id).select("id");
    if (error) {
      toast.error((error as Error).message);
      return;
    }
    toast.success("Tagihan berhasil dihapus");
    setDeleteFor(null);
    void reload();
  };

  const wargaName = (id: string | null) =>
    id ? (wargaList.find((w) => w.id === id)?.nama ?? "—") : "Semua Warga";

  const activeBillsCount = bills.filter((b) => b.status === "approved").length;
  const pendingApprovalCount = bills.filter((b) => b.status === "pending_approval").length;

  const totalUnpaid = useMemo(
    () => calculateTotalUnpaid(bills, paymentsList),
    [bills, paymentsList],
  );
  const totalPaid = useMemo(() => calculateTotalPaid(bills, paymentsList), [bills, paymentsList]);

  const monthLabel = (key: string) => {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m, 1).toLocaleString("id-ID", { month: "long", year: "numeric" });
  };

  const monthOptions = useMemo(() => {
    const months = new Set<string>();
    bills.forEach((b) => {
      if (b.due_date) {
        const d = new Date(b.due_date);
        if (!isNaN(d.getTime())) {
          months.add(`${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`);
        }
      }
    });
    return Array.from(months).sort().reverse();
  }, [bills]);

  const filteredBills = useMemo(() => {
    if (selectedMonth === "all") return bills;
    return bills.filter((b) => {
      if (!b.due_date) return false;
      const d = new Date(b.due_date);
      if (isNaN(d.getTime())) return false;
      const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
      return key === selectedMonth;
    });
  }, [bills, selectedMonth]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 rounded-2xl">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Pemasukan Aktif
          </p>
          <p className="text-2xl font-extrabold mt-2">{activeBillsCount}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Pengajuan
          </p>
          <p className="text-2xl font-extrabold mt-2 text-warning-foreground">
            {pendingApprovalCount}
          </p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Total Pemasukan Belum Dibayar
          </p>
          <p className="text-2xl font-extrabold mt-2 text-destructive">{rupiah(totalUnpaid)}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Total Pemasukan Sudah Dibayar
          </p>
          <p className="text-2xl font-extrabold mt-2 text-emerald-600 dark:text-emerald-400">
            {rupiah(totalPaid)}
          </p>
        </Card>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <h3 className="font-bold tracking-tight">Daftar Pemasukan</h3>
        <div className="flex items-center gap-2">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="text-xs border rounded-lg px-2 py-1.5 bg-background text-foreground h-9"
          >
            <option value="all">Semua Bulan</option>
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
          <Button
            className="rounded-xl"
            onClick={() => {
              setEditFor(null);
              setOpen(true);
            }}
          >
            <Plus className="size-4 mr-1" />
            Buat Pemasukan
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto border rounded-2xl bg-card">
        <table className="w-full min-w-[950px] table-fixed text-sm">
          <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
            <tr>
              <th className="py-3 px-3 w-[5%] text-center font-semibold whitespace-nowrap">Id</th>
              <th className="py-3 px-3 w-[13%] text-left font-semibold">Username</th>
              <th className="py-3 px-3 w-[15%] text-left font-semibold">Jenis Pemasukan</th>
              <th className="py-3 px-3 w-[18%] text-left font-semibold">Keterangan</th>
              <th className="py-3 px-3 w-[11%] text-left font-semibold whitespace-nowrap">
                Tanggal
              </th>
              <th className="py-3 px-3 w-[11%] text-center font-semibold whitespace-nowrap">
                Nominal
              </th>
              <th className="py-3 px-3 w-[10%] text-center font-semibold whitespace-nowrap">
                Bukti Pembayaran
              </th>
              <th className="py-3 px-3 w-[8%] text-center font-semibold whitespace-nowrap">
                Status
              </th>
              <th className="py-3 px-3 w-[9%] text-center font-semibold whitespace-nowrap">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {filteredBills.map((b, idx) => {
              const relatedPayments = paymentsList.filter((p) => p.bill_id === b.id);
              const withBukti = relatedPayments.filter((p) => !!p.bukti_url);
              const stat = paymentMap.get(b.id) ?? { lunas: 0, pending: 0, total: 0 };
              const totalTarget = b.target_user_id ? 1 : wargaList.length;

              return (
                <tr key={b.id} className="hover:bg-secondary/20 transition-colors">
                  <td className="py-3 px-3 text-center font-mono text-xs text-muted-foreground align-middle whitespace-nowrap">
                    {idx + 1}
                  </td>
                  <td className="py-3 px-3 text-left align-middle">
                    <p
                      className="font-semibold text-foreground leading-tight text-xs truncate"
                      title={wargaName(b.target_user_id)}
                    >
                      {wargaName(b.target_user_id)}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-left align-middle">
                    <p className="font-semibold text-foreground leading-tight text-xs break-words">
                      {b.judul}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-left text-muted-foreground text-xs align-middle">
                    <p className="line-clamp-2 leading-relaxed break-words">{b.deskripsi || "—"}</p>
                  </td>
                  <td className="py-3 px-3 text-left text-muted-foreground text-xs align-middle whitespace-nowrap">
                    {b.due_date
                      ? formatDDMMYYYY(b.due_date)
                      : b.created_at
                        ? formatDDMMYYYY(b.created_at.split("T")[0])
                        : "—"}
                  </td>
                  <td className="py-3 px-3 text-center font-semibold text-xs text-foreground align-middle whitespace-nowrap">
                    {rupiah(Number(b.nominal))}
                  </td>
                  <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                    {withBukti.length === 1 && withBukti[0].bukti_url ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[10px] font-semibold gap-1 px-2 rounded-lg text-primary border-primary/30 hover:bg-primary/10"
                        onClick={() => setPreviewBuktiUrl(withBukti[0].bukti_url)}
                      >
                        <FileText className="size-3.5" />
                        Lihat Bukti
                      </Button>
                    ) : withBukti.length > 1 ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[10px] font-semibold gap-1 px-2 rounded-lg text-primary border-primary/30 hover:bg-primary/10"
                        onClick={() => setInfoFor(b)}
                      >
                        <FileText className="size-3.5" />
                        {withBukti.length} Bukti
                      </Button>
                    ) : (
                      <span className="text-muted-foreground text-xs font-normal">—</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center align-middle whitespace-nowrap space-y-1">
                    {(() => {
                      if (b.status === "archived" || b.status === "rejected") {
                        return (
                          <Badge
                            variant="outline"
                            className="bg-rose-500/10 text-rose-600 border-rose-200 rounded-md text-[10px] uppercase font-bold px-2 py-0.5"
                          >
                            Ditolak
                          </Badge>
                        );
                      }
                      if (b.status === "pending_approval") {
                        return (
                          <Badge
                            variant="outline"
                            className="bg-amber-500/10 text-amber-600 border-amber-200 rounded-md text-[10px] uppercase font-bold px-2 py-0.5"
                          >
                            Pengajuan
                          </Badge>
                        );
                      }
                      return (
                        <Badge
                          variant="outline"
                          className="bg-emerald-500/10 text-emerald-600 border-emerald-200 rounded-md text-[10px] uppercase font-bold px-2 py-0.5"
                        >
                          Disetujui
                        </Badge>
                      );
                    })()}
                  </td>
                  <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-[10px] px-2 rounded-lg text-primary hover:bg-primary/10"
                      onClick={() => {
                        setEditFor(b);
                        setOpen(true);
                      }}
                      title="Edit Pemasukan"
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  </td>
                </tr>
              );
            })}
            {filteredBills.length === 0 && (
              <tr>
                <td colSpan={9} className="py-12 text-center text-xs text-muted-foreground">
                  Belum ada tagihan dibuat.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!previewBuktiUrl} onOpenChange={(o) => !o && setPreviewBuktiUrl(null)}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <FileText className="size-4 text-primary" />
              Bukti Pembayaran
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 flex flex-col items-center justify-center">
            {signedPreviewUrl ? (
              <img
                src={signedPreviewUrl}
                alt="Bukti Pembayaran"
                className="rounded-xl w-full max-h-[450px] object-contain border"
              />
            ) : (
              <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin text-primary" />
                Memuat bukti pembayaran…
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <BillFormDialog
        open={open}
        onOpenChange={(o: boolean) => {
          setOpen(o);
          if (!o) setEditFor(null);
        }}
        editFor={editFor}
        wargaList={wargaList}
        onSaved={reload}
      />

      <Dialog open={!!infoFor} onOpenChange={(o) => !o && setInfoFor(null)}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle>Detail Tagihan</DialogTitle>
          </DialogHeader>
          {infoFor && <BillInfoDetail bill={infoFor} wargaList={wargaList} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteFor} onOpenChange={(o) => !o && setDeleteFor(null)}>
        <AlertDialogContent className="rounded-2xl max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold flex items-center gap-2 text-destructive">
              <Trash2 className="size-5" />
              Hapus Tagihan / Iuran
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground mt-1">
              Apakah Anda yakin ingin menghapus tagihan{" "}
              <strong className="text-foreground">{deleteFor?.judul}</strong>? Seluruh data
              pembayaran warga terkait tagihan ini juga akan dihapus. Tindakan ini tidak dapat
              dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 flex gap-2 justify-end">
            <AlertDialogCancel className="rounded-xl h-9 text-xs">Batal</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl h-9 text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteFor && void remove(deleteFor)}
            >
              Ya, Hapus Tagihan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function BillInfoDetail({ bill, wargaList }: { bill: BillRow; wargaList: WargaRow[] }) {
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<
    {
      id: string;
      status: string;
      user_id: string;
      created_at: string;
      catatan: string | null;
      bukti_url: string | null;
      profile: { nama: string; blok_rumah: string | null } | null;
    }[]
  >([]);
  const [detailBuktiUrl, setDetailBuktiUrl] = useState<string | null>(null);
  const [signedDetailUrl, setSignedDetailUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!detailBuktiUrl) {
      setSignedDetailUrl(null);
      return;
    }
    let active = true;
    void supabase.storage
      .from("bukti-pembayaran")
      .createSignedUrl(detailBuktiUrl, 600)
      .then(({ data }) => {
        if (active && data?.signedUrl) {
          setSignedDetailUrl(data.signedUrl);
        }
      });
    return () => {
      active = false;
    };
  }, [detailBuktiUrl]);

  useEffect(() => {
    let active = true;
    const fetchPayments = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("payments")
        .select("id, status, user_id, created_at, catatan, bukti_url")
        .eq("bill_id", bill.id);

      if (!active) return;
      if (error) {
        toast.error("Gagal memuat status pembayaran warga");
        setLoading(false);
        return;
      }

      const userIds = Array.from(new Set((data ?? []).map((p) => p.user_id)));
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, nama, blok_rumah")
          .in("id", userIds);

        const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
        const merged = (data ?? []).map((p) => ({
          ...p,
          profile: profileMap.get(p.user_id) ?? null,
        }));
        setPayments(merged);
      } else {
        setPayments([]);
      }
      setLoading(false);
    };
    void fetchPayments();
    return () => {
      active = false;
    };
  }, [bill.id]);

  const targetWarga = useMemo(() => {
    const list = bill.target_user_id
      ? wargaList.filter((w) => w.id === bill.target_user_id)
      : wargaList;

    return list.map((w) => {
      const payment = payments.find((p) => p.user_id === w.id);
      return {
        warga: w,
        status: payment ? payment.status : "belum_bayar",
        tanggal: payment?.created_at ? new Date(payment.created_at) : null,
        catatan: payment?.catatan || null,
        bukti_url: payment?.bukti_url || null,
      };
    });
  }, [bill.target_user_id, wargaList, payments]);

  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-3 border-b pb-4">
        <div>
          <p className="text-[10px] uppercase text-muted-foreground font-bold">Jenis Pemasukan</p>
          <p className="font-semibold text-foreground">{bill.judul}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-muted-foreground font-bold">Nominal</p>
          <p className="font-bold text-foreground text-base">{rupiah(Number(bill.nominal))}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-muted-foreground font-bold">
            Tanggal Jatuh Tempo
          </p>
          <p className="font-semibold text-muted-foreground">
            {tanggalSingkat(bill.due_date ?? "")}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-muted-foreground font-bold">
            Target Username / Warga
          </p>
          <p className="font-semibold text-muted-foreground">
            {bill.target_user_id
              ? (wargaList.find((w) => w.id === bill.target_user_id)?.nama ?? "Warga Tertentu")
              : "Semua Warga"}
          </p>
        </div>
      </div>

      {bill.deskripsi && (
        <div className="border-b pb-4">
          <p className="text-[10px] uppercase text-muted-foreground font-bold mb-1">Keterangan</p>
          <p className="text-muted-foreground text-xs leading-relaxed">{bill.deskripsi}</p>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs uppercase text-muted-foreground font-bold">
            Status Pembayaran Warga
          </p>
          <Badge className="bg-success/15 text-success rounded-md text-[10px]">
            {targetWarga.filter((t) => t.status === "lunas").length}/{targetWarga.length} Lunas
          </Badge>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-xs text-muted-foreground gap-1.5">
            <Loader2 className="size-4 animate-spin text-primary" />
            Memuat data pembayaran...
          </div>
        ) : targetWarga.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            Tidak ada target warga aktif.
          </p>
        ) : (
          <div className="max-h-[220px] overflow-y-auto border rounded-xl divide-y bg-secondary/5">
            {targetWarga.map((t) => (
              <div
                key={t.warga.id}
                className="p-2.5 flex items-center justify-between text-xs hover:bg-secondary/20 transition-colors"
              >
                <div className="min-w-0 flex-1 pr-2">
                  <div className="font-medium text-foreground truncate">{t.warga.nama}</div>
                  <div className="text-[10px] text-muted-foreground">
                    Blok {t.warga.blok_rumah || "—"}
                    {t.tanggal && ` • ${tanggalSingkat(t.tanggal.toISOString())}`}
                  </div>
                  {t.catatan && (
                    <div className="text-[10px] text-muted-foreground italic mt-0.5 truncate">
                      " {t.catatan} "
                    </div>
                  )}
                </div>
                <div className="shrink-0 flex items-center gap-2">
                  {t.bukti_url && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 text-[10px] font-semibold text-primary hover:bg-primary/10 px-1.5 rounded-md gap-1"
                      onClick={() => setDetailBuktiUrl(t.bukti_url)}
                    >
                      <FileText className="size-3" />
                      Bukti
                    </Button>
                  )}
                  <Badge
                    className={`rounded-md text-[9px] font-bold uppercase tracking-wider px-1.5 py-0 ${
                      t.status === "lunas"
                        ? "bg-success/15 text-success hover:bg-success/20"
                        : t.status === "pending"
                          ? "bg-warning/15 text-warning-foreground hover:bg-warning/20"
                          : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                  >
                    {t.status === "lunas"
                      ? "Lunas"
                      : t.status === "pending"
                        ? "Pending"
                        : "Belum Bayar"}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!detailBuktiUrl} onOpenChange={(o) => !o && setDetailBuktiUrl(null)}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <FileText className="size-4 text-primary" />
              Bukti Pembayaran Warga
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 flex flex-col items-center justify-center">
            {signedDetailUrl ? (
              <img
                src={signedDetailUrl}
                alt="Bukti Pembayaran"
                className="rounded-xl w-full max-h-[450px] object-contain border"
              />
            ) : (
              <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin text-primary" />
                Memuat bukti pembayaran…
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BillFormDialog({
  open,
  onOpenChange,
  editFor,
  wargaList,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editFor: BillRow | null;
  wargaList: WargaRow[];
  onSaved: () => Promise<void>;
}) {
  const { user } = useAuth();
  const [judul, setJudul] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [nominal, setNominal] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [targetType, setTargetType] = useState<"all" | "user">("all");
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editFor) {
      setJudul(editFor.judul);
      setDeskripsi(editFor.deskripsi ?? "");
      setNominal(formatRibuan(editFor.nominal));
      setDueDate(editFor.due_date ?? "");
      setTargetType(editFor.target_user_id ? "user" : "all");
      setSelectedUsers(editFor.target_user_id ? [editFor.target_user_id] : []);
    } else {
      setJudul("Iuran Kebersihan");
      setDeskripsi("");
      setNominal("");
      const defaultDate = new Date();
      defaultDate.setDate(defaultDate.getDate() + 14);
      const year = defaultDate.getFullYear();
      const month = String(defaultDate.getMonth() + 1).padStart(2, "0");
      const day = String(defaultDate.getDate()).padStart(2, "0");
      setDueDate(`${year}-${month}-${day}`);
      setTargetType("all");
      setSelectedUsers([]);
    }
  }, [editFor, open]);

  const targetCount = editFor ? 1 : targetType === "all" ? wargaList.length : selectedUsers.length;

  const submit = async () => {
    const numNominal = parseRibuan(nominal);
    if (!judul.trim()) {
      toast.error("Jenis pemasukan wajib diisi");
      return;
    }
    if (!numNominal || numNominal <= 0) {
      toast.error("Nominal wajib diisi dan harus lebih dari 0");
      return;
    }
    if (!dueDate) {
      toast.error("Tanggal jatuh tempo wajib diisi");
      return;
    }
    const d = new Date();
    const todayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (dueDate < todayStr) {
      toast.error(
        "Tanggal jatuh tempo tidak boleh tanggal yang sudah lewat (harus hari ini atau tanggal yang akan datang)",
      );
      return;
    }
    if (targetType === "all" && wargaList.length === 0) {
      toast.error("Tidak dapat membuat tagihan: Belum ada warga terdaftar di RT.");
      return;
    }
    if (targetType === "user" && selectedUsers.length === 0) {
      toast.error("Pilih minimal satu username / warga");
      return;
    }

    setBusy(true);
    try {
      if (editFor) {
        const { error } = await supabase
          .from("bills")
          .update({
            judul,
            deskripsi: deskripsi || null,
            nominal: numNominal,
            due_date: dueDate,
          })
          .eq("id", editFor.id);
        if (error) throw error;
        toast.success("Tagihan diperbarui");
      } else {
        let targets: (string | null)[] = [null];
        if (targetType === "user") {
          targets = selectedUsers;
        }
        const perPersonNominal =
          targetType === "user" && targets.length > 0
            ? Math.round(numNominal / targets.length)
            : numNominal;
        const rows = targets.map((t) => ({
          judul,
          deskripsi: deskripsi || null,
          nominal: perPersonNominal,
          due_date: dueDate,
          target_user_id: t,
          created_by: user?.id,
          status: "pending_approval" as const,
        }));
        const { error } = await supabase.from("bills").insert(rows);
        if (error) throw error;

        // Notifikasi ke admin bahwa ada tagihan baru menunggu persetujuan
        const { data: admins } = await supabase
          .from("user_roles")
          .select("user_id")
          .in("role", ["admin", "superadmin"]);
        if (admins?.length) {
          await supabase.from("notifications").insert(
            (admins as { user_id: string }[]).map((a) => ({
              user_id: a.user_id,
              judul: "Tagihan Baru Menunggu Persetujuan",
              isi: `${judul} — ${rupiah(perPersonNominal)}. Jatuh tempo ${dueDate}.`,
              tipe: "info",
              link: "/admin",
            })),
          );
        }
        toast.success(`Tagihan dibuat (${rupiah(perPersonNominal)} / warga)`);
      }
      onOpenChange(false);
      await onSaved();
    } catch (e) {
      toast.error("Gagal menyimpan", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-lg">
        <DialogHeader>
          <DialogTitle>{editFor ? "Edit Pemasukan" : "Buat Pemasukan Baru"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          <div>
            <Label className="font-semibold text-xs text-foreground">Jenis Pemasukan</Label>
            <Select
              value={
                ["Iuran Kebersihan", "Iuran Keamanan", "Kebersihan", "Keamanan"].includes(judul)
                  ? judul === "Kebersihan"
                    ? "Iuran Kebersihan"
                    : judul === "Keamanan"
                      ? "Iuran Keamanan"
                      : judul
                  : "Lain-lain"
              }
              onValueChange={(val) => setJudul(val)}
            >
              <SelectTrigger className="mt-1 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Iuran Kebersihan">Iuran Kebersihan</SelectItem>
                <SelectItem value="Iuran Keamanan">Iuran Keamanan</SelectItem>
                <SelectItem value="Lain-lain">Lain-lain</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="font-semibold text-xs text-foreground">Keterangan (opsional)</Label>
            <Textarea
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              className="mt-1 rounded-xl"
              rows={2}
            />
          </div>
          <div>
            <Label className="font-semibold text-xs text-foreground">Nominal Pemasukan (Rp)</Label>
            <Input
              type="text"
              inputMode="numeric"
              value={nominal}
              onChange={(e) => setNominal(formatRibuan(e.target.value))}
              className="mt-1 rounded-xl"
            />
            {parseRibuan(nominal) > 0 && !editFor && (
              <div
                className={`mt-1.5 text-[11px] font-medium rounded-lg p-2 flex items-center justify-between border ${
                  targetCount > 0
                    ? "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-200 dark:border-emerald-900/40"
                    : "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-200 dark:border-amber-900/40"
                }`}
              >
                {targetCount > 0 ? (
                  <>
                    <span>Pembagian per warga ({targetCount} warga):</span>
                    <span className="font-bold">
                      {rupiah(Math.round(parseRibuan(nominal) / targetCount))} / warga
                    </span>
                  </>
                ) : (
                  <span className="font-medium">
                    ⚠️ Belum ada warga terdaftar (0 warga). Tagihan tidak dapat dibagi.
                  </span>
                )}
              </div>
            )}
          </div>
          <div>
            <Label className="font-semibold text-xs text-foreground">Tanggal (Jatuh Tempo)</Label>
            <div className="mt-1">
              <DatePickerDDMMYYYY value={dueDate} onChange={setDueDate} disablePast />
            </div>
          </div>
          {!editFor && (
            <>
              <div>
                <Label className="font-semibold text-xs text-foreground">
                  Username / Warga Target
                </Label>
                <Select value={targetType} onValueChange={(v: "all" | "user") => setTargetType(v)}>
                  <SelectTrigger className="mt-1.5 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Warga</SelectItem>
                    <SelectItem value="user">Warga Tertentu / Username</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {targetType === "user" && (
                <div className="space-y-2 mt-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold">
                      Pilih Username / Warga ({selectedUsers.length} terpilih)
                    </Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs px-2 hover:bg-secondary text-primary"
                      onClick={() => {
                        if (selectedUsers.length === wargaList.length) {
                          setSelectedUsers([]);
                        } else {
                          setSelectedUsers(wargaList.map((w) => w.id));
                        }
                      }}
                    >
                      {selectedUsers.length === wargaList.length
                        ? "Batal Pilih Semua"
                        : "Pilih Semua"}
                    </Button>
                  </div>
                  <div className="max-h-48 overflow-y-auto border rounded-xl p-3 divide-y bg-background space-y-1">
                    {wargaList.map((w) => {
                      const isChecked = selectedUsers.includes(w.id);
                      return (
                        <label
                          key={w.id}
                          className="flex items-center gap-2.5 py-1.5 px-1 hover:bg-secondary/40 rounded-lg cursor-pointer transition-colors"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            className="rounded border-gray-300 text-primary focus:ring-primary size-4 cursor-pointer"
                            onChange={() => {
                              if (isChecked) {
                                setSelectedUsers(selectedUsers.filter((id) => id !== w.id));
                              } else {
                                setSelectedUsers([...selectedUsers, w.id]);
                              }
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-foreground">{w.nama}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            className="rounded-xl"
            disabled={busy || !judul.trim() || !nominal || Number(nominal) <= 0 || !dueDate}
            onClick={submit}
          >
            {busy ? (
              <>
                <Loader2 className="size-3.5 animate-spin mr-1.5" />
                Menyimpan…
              </>
            ) : editFor ? (
              "Simpan Perubahan"
            ) : (
              "Buat Tagihan"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Combined sections per DRAFT revision ─────────────────── */

/* ── Combined sections per DRAFT revision ─────────────────── */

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
      .channel("laporan-riwayat-realtime")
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

function PemasukanSection() {
  return (
    <div className="space-y-8">
      <TagihanSection />
    </div>
  );
}

function PengeluaranSection() {
  return (
    <div className="space-y-8">
      <BendaharaExpenseSection />
    </div>
  );
}
