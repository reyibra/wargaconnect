import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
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
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { RequireRole } from "@/components/require-role";
import { AppShell, type NavItem } from "@/components/app-shell";
import { rupiah, tanggalSingkat, waktuRelatif, exportCsv } from "@/lib/format";
import { verifyPayment } from "@/lib/payments";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  PieChart as PieIcon,
  FileBarChart,
  Plus,
  CheckCircle2,
  X,
  Eye,
  Loader2,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  FileText,
  Trash2,
  Pencil,
  AlertTriangle,
  Download,
  ChevronLeft,
  ChevronRight,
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
      { title: "Bendahara — WargaConnect" },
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
        <p className="text-sm text-muted-foreground mt-1">{error.message}</p>
        <Button className="mt-4 rounded-xl" onClick={reset}>
          Coba Lagi
        </Button>
      </div>
    </div>
  ),
});

type Section = "ringkasan" | "tagihan" | "verifikasi" | "pengajuan" | "transaksi" | "laporan";

function BendaharaApp() {
  const { profile } = useAuth();
  const [section, setSection] = useState<Section>("ringkasan");
  const [pendingPayments, setPendingPayments] = useState(0);
  const [pendingBills, setPendingBills] = useState(0);

  useEffect(() => {
    const load = async () => {
      const [{ count: payCount }, { count: billCount }] = await Promise.all([
        supabase
          .from("payments")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
        supabase
          .from("bills")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending_approval"),
      ]);
      setPendingPayments(payCount ?? 0);
      setPendingBills(billCount ?? 0);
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
    { key: "ringkasan", label: "Ringkasan", icon: PieIcon },
    { key: "tagihan", label: "Tagihan", icon: FileText, badge: pendingBills },
    { key: "verifikasi", label: "Verifikasi Pembayaran", icon: Receipt, badge: pendingPayments },
    { key: "pengajuan", label: "Pengajuan Pengeluaran", icon: ArrowUpRight },
    { key: "transaksi", label: "Transaksi Kas", icon: Banknote },
    { key: "laporan", label: "Laporan", icon: FileBarChart },
  ];

  return (
    <AppShell
      role="bendahara"
      roleLabel="Bendahara RT"
      accentColor="bg-success"
      nav={nav}
      activeKey={section}
      onNavChange={(k) => setSection(k as Section)}
    >
      {section === "ringkasan" && <RingkasanSection />}
      {section === "tagihan" && <TagihanSection />}
      {section === "verifikasi" && <VerifikasiSection />}
      {section === "pengajuan" && <BendaharaExpenseSection />}
      {section === "transaksi" && <TransaksiSection />}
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
};

function useTransactions() {
  const [txs, setTxs] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = async () => {
    const { data } = await supabase
      .from("finance_transactions")
      .select("id,tipe,kategori,nominal,tanggal,deskripsi")
      .order("tanggal", { ascending: false });
    setTxs((data ?? []) as Tx[]);
    setLoading(false);
  };
  useEffect(() => {
    void reload();
  }, []);
  return { txs, loading, reload };
}

function RingkasanSection() {
  const { txs, loading } = useTransactions();
  const masuk = txs.filter((t) => t.tipe === "masuk").reduce((s, t) => s + Number(t.nominal), 0);
  const keluar = txs.filter((t) => t.tipe === "keluar").reduce((s, t) => s + Number(t.nominal), 0);
  const saldo = masuk - keluar;
  const thisMonth = new Date();
  thisMonth.setDate(1);
  const masukBulan = txs
    .filter((t) => t.tipe === "masuk" && new Date(t.tanggal) >= thisMonth)
    .reduce((s, t) => s + Number(t.nominal), 0);
  const keluarBulan = txs
    .filter((t) => t.tipe === "keluar" && new Date(t.tanggal) >= thisMonth)
    .reduce((s, t) => s + Number(t.nominal), 0);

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
    return Array.from(map.entries())
      .sort()
      .slice(-6)
      .map(([k, v]) => {
        const [y, m] = k.split("-").map(Number);
        return {
          label: new Date(y, m, 1).toLocaleString("id-ID", { month: "short" }),
          saldo: v.masuk - v.keluar,
          ...v,
        };
      });
  }, [txs]);

  const kategoriPie = useMemo(() => {
    const map = new Map<string, number>();
    txs
      .filter((t) => t.tipe === "keluar")
      .forEach((t) => {
        map.set(t.kategori, (map.get(t.kategori) ?? 0) + Number(t.nominal));
      });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [txs]);

  if (loading) {
    return (
      <div className="space-y-6">
        <StatCardsSkeleton />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ChartSkeleton height="h-72" />
          <ChartSkeleton height="h-72" />
        </div>
        <CardListSkeleton count={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 rounded-2xl bg-foreground text-background relative overflow-hidden">
          <div className="absolute -top-12 -right-12 size-36 rounded-full bg-success/30 blur-2xl" />
          <p className="text-[10px] uppercase tracking-wider opacity-70 font-bold relative">
            Saldo Kas RT
          </p>
          <p className="text-3xl font-extrabold mt-2 tracking-tight relative">{rupiah(saldo)}</p>
          <p className="text-[11px] mt-1 opacity-70 relative">Posisi terkini</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ArrowDownLeft className="size-3.5 text-success" />
            Pemasukan Bulan Ini
          </div>
          <p className="text-2xl font-extrabold mt-2 text-success">{rupiah(masukBulan)}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ArrowUpRight className="size-3.5 text-destructive" />
            Pengeluaran Bulan Ini
          </div>
          <p className="text-2xl font-extrabold mt-2 text-destructive">{rupiah(keluarBulan)}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <TrendingUp className="size-3.5 text-info" />
            Total Transaksi
          </div>
          <p className="text-2xl font-extrabold mt-2">{txs.length}</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-6 rounded-2xl lg:col-span-2">
          <h3 className="font-bold tracking-tight mb-4">Trend Saldo 6 Bulan</h3>
          <div className="h-72">
            <ResponsiveContainer>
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
          </div>
        </Card>

        <Card className="p-6 rounded-2xl">
          <h3 className="font-bold tracking-tight mb-4">Komposisi Pengeluaran</h3>
          <div className="h-72">
            {kategoriPie.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                Belum ada pengeluaran.
              </div>
            ) : (
              <ResponsiveContainer>
                <BarChart data={kategoriPie} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis
                    type="number"
                    stroke="var(--color-muted-foreground)"
                    fontSize={11}
                    tickFormatter={(v) => `${(v / 1000000).toFixed(1)}jt`}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="var(--color-muted-foreground)"
                    fontSize={11}
                    width={80}
                  />
                  <Tooltip
                    formatter={(v: number) => rupiah(v)}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--color-border)",
                      background: "var(--color-card)",
                    }}
                  />
                  <Bar dataKey="value" fill="oklch(0.62 0.22 25)" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      <Card className="p-6 rounded-2xl">
        <h3 className="font-bold tracking-tight mb-4">Transaksi Terbaru</h3>
        <div className="space-y-2">
          {txs.slice(0, 8).map((t) => (
            <div key={t.id} className="flex items-center gap-3 py-2 border-b last:border-0">
              <div
                className={`size-9 rounded-xl flex items-center justify-center ${t.tipe === "masuk" ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}`}
              >
                {t.tipe === "masuk" ? (
                  <ArrowDownLeft className="size-4" />
                ) : (
                  <ArrowUpRight className="size-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate">{t.kategori}</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {t.deskripsi || "—"} • {tanggalSingkat(t.tanggal)}
                </p>
              </div>
              <p
                className={`text-sm font-bold ${t.tipe === "masuk" ? "text-success" : "text-destructive"}`}
              >
                {t.tipe === "masuk" ? "+" : "-"}
                {rupiah(Number(t.nominal))}
              </p>
            </div>
          ))}
          {txs.length === 0 && (
            <EmptyState
              icon={Banknote}
              title="Belum ada transaksi"
              description="Transaksi kas RT akan muncul di sini."
            />
          )}
        </div>
      </Card>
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

  const Row = ({ it }: { it: Item }) => (
    <Card className="p-4 rounded-2xl flex items-center gap-4 flex-wrap">
      <div className="size-11 rounded-xl bg-success/15 text-success flex items-center justify-center font-bold">
        {(it.profiles?.nama ?? "?").charAt(0)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-sm">
          {it.profiles?.nama}{" "}
          <span className="text-muted-foreground text-xs">• {it.profiles?.blok_rumah}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          {it.bills?.judul} • {waktuRelatif(it.created_at)}
        </p>
      </div>
      <p className="text-base font-extrabold">{rupiah(Number(it.nominal))}</p>
      {it.status === "pending" ? (
        <div className="flex gap-2">
          {it.bukti_url && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-xl"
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
            className="rounded-xl bg-success text-success-foreground hover:bg-success/90"
            onClick={() => verify(it, true)}
          >
            <CheckCircle2 className="size-3.5 mr-1" />
            Setujui
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl"
            onClick={() => verify(it, false)}
          >
            <X className="size-3.5 mr-1" />
            Tolak
          </Button>
        </div>
      ) : (
        <Badge
          className={`rounded-md uppercase text-[10px] ${it.status === "lunas" ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}`}
        >
          {it.status}
        </Badge>
      )}
      <Dialog open={openId === it.id} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle>Bukti Pembayaran</DialogTitle>
          </DialogHeader>
          {it.bukti_url && signed[it.bukti_url] ? (
            <img src={signed[it.bukti_url]} alt="bukti" className="rounded-xl w-full" />
          ) : (
            <p className="text-sm text-muted-foreground">Memuat…</p>
          )}
          {it.catatan && (
            <p className="text-sm mt-2">
              <b>Catatan:</b> {it.catatan}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );

  return (
    <Tabs
      value={tab}
      onValueChange={(v) => {
        setTab(v as "pending" | "riwayat");
        setPage(0);
      }}
    >
      <TabsList className="rounded-xl">
        <TabsTrigger value="pending" className="rounded-lg">
          Menunggu ({pendingCount})
        </TabsTrigger>
        <TabsTrigger value="riwayat" className="rounded-lg">
          Riwayat ({riwayatCount})
        </TabsTrigger>
      </TabsList>
      <TabsContent value={tab} className="space-y-3 mt-4">
        {items.map((p) => (
          <Row key={p.id} it={p} />
        ))}
        {items.length === 0 &&
          (tab === "pending" ? (
            <EmptyState
              icon={Receipt}
              title="Tidak ada pembayaran menunggu"
              description="Pembayaran baru akan muncul di sini."
            />
          ) : (
            <EmptyState
              icon={Receipt}
              title="Belum ada riwayat verifikasi"
              description="Riwayat verifikasi pembayaran akan muncul di sini."
            />
          ))}
        <Pager
          page={page}
          total={tab === "pending" ? pendingCount : riwayatCount}
          pageSize={PAGE}
          onPage={setPage}
        />
      </TabsContent>
    </Tabs>
  );
}

function TransaksiSection() {
  const [txs, setTxs] = useState<Tx[]>([]);
  const [filter, setFilter] = useState<"all" | "masuk" | "keluar">("all");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  const reload = async () => {
    const from = page * PAGE,
      to = from + PAGE - 1;
    // Hitungan penuh sesuai filter (akurat terhadap seluruh dataset).
    const countQuery = supabase
      .from("finance_transactions")
      .select("id", { count: "exact", head: true });
    const { count } = await (filter === "all" ? countQuery : countQuery.eq("tipe", filter));
    setTotal(count ?? 0);
    const dataQuery = supabase
      .from("finance_transactions")
      .select("id,tipe,kategori,nominal,tanggal,deskripsi")
      .order("tanggal", { ascending: false });
    const { data } = await (filter === "all" ? dataQuery : dataQuery.eq("tipe", filter)).range(
      from,
      to,
    );
    setTxs((data ?? []) as Tx[]);
  };
  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, page]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Tabs
          value={filter}
          onValueChange={(v) => {
            setFilter(v as typeof filter);
            setPage(0);
          }}
        >
          <TabsList className="rounded-xl">
            <TabsTrigger value="all" className="rounded-lg">
              Semua
            </TabsTrigger>
            <TabsTrigger value="masuk" className="rounded-lg">
              Pemasukan
            </TabsTrigger>
            <TabsTrigger value="keluar" className="rounded-lg">
              Pengeluaran
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <NewTxDialog onSaved={reload} />
      </div>

      <Card className="rounded-2xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/40">
            <tr>
              <th className="py-3 px-4">Tanggal</th>
              <th>Kategori</th>
              <th>Deskripsi</th>
              <th>Tipe</th>
              <th className="text-right pr-4">Nominal</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {txs.map((t) => (
              <tr key={t.id} className="hover:bg-secondary/30">
                <td className="py-3 px-4 text-muted-foreground">{tanggalSingkat(t.tanggal)}</td>
                <td className="font-medium">{t.kategori}</td>
                <td className="text-muted-foreground max-w-md truncate">{t.deskripsi}</td>
                <td>
                  <Badge
                    className={`rounded-md uppercase text-[10px] ${t.tipe === "masuk" ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}`}
                  >
                    {t.tipe}
                  </Badge>
                </td>
                <td
                  className={`text-right pr-4 font-bold ${t.tipe === "masuk" ? "text-success" : "text-destructive"}`}
                >
                  {t.tipe === "masuk" ? "+" : "-"}
                  {rupiah(Number(t.nominal))}
                </td>
              </tr>
            ))}
            {txs.length === 0 && (
              <tr>
                <td colSpan={5}>
                  <EmptyState
                    icon={Banknote}
                    title="Tidak ada transaksi"
                    description="Transaksi sesuai filter akan muncul di sini."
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

const KATEGORI_PEMASUKAN = [
  "Iuran Manual",
  "Donasi",
  "Sumbangan",
  "Pengembalian Dana",
  "Lain-lain",
];

function NewTxDialog({ onSaved }: { onSaved: () => Promise<void> }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [kategori, setKategori] = useState(KATEGORI_PEMASUKAN[0]);
  const [nominal, setNominal] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!nominal || Number(nominal) <= 0) {
      toast.error("Nominal wajib diisi dan harus lebih dari 0");
      return;
    }
    if (!deskripsi.trim()) {
      toast.error("Deskripsi wajib diisi untuk audit trail");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("finance_transactions").insert({
      tipe: "masuk",
      kategori,
      nominal: Number(nominal),
      deskripsi: deskripsi.trim(),
      created_by: user?.id,
    });
    if (!error) {
      await supabase.from("activity_logs").insert({
        user_id: user?.id,
        aksi: "create_transaction",
        entitas: "finance_transactions",
        metadata: { tipe: "masuk", kategori, nominal: Number(nominal) },
      });
    }
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Pemasukan tersimpan");
    setOpen(false);
    setNominal("");
    setDeskripsi("");
    await onSaved();
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-xl">
          <Plus className="size-4 mr-1" />
          Catat Pemasukan
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Catat Pemasukan Kas</DialogTitle>
        </DialogHeader>
        <div className="rounded-xl bg-info/10 border border-info/20 px-3 py-2.5 text-xs text-info">
          <b>Info:</b> Pemasukan dari iuran warga otomatis tercatat saat Anda memverifikasi
          pembayaran. Menu ini hanya untuk pemasukan non-iuran (donasi, sumbangan, dll). Pengeluaran
          wajib melalui menu <b>Pengajuan Pengeluaran</b> dan persetujuan Admin RT.
        </div>
        <div className="space-y-3">
          <div>
            <Label>Kategori</Label>
            <Select value={kategori} onValueChange={setKategori}>
              <SelectTrigger className="mt-1.5 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KATEGORI_PEMASUKAN.map((k) => (
                  <SelectItem key={k} value={k}>
                    {k}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Nominal</Label>
            <Input
              type="number"
              value={nominal}
              onChange={(e) => setNominal(e.target.value)}
              className="mt-1.5 rounded-xl"
            />
          </div>
          <div>
            <Label>
              Deskripsi <span className="text-destructive">*</span>
            </Label>
            <Textarea
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              className="mt-1.5 rounded-xl"
              rows={2}
              placeholder="Wajib diisi — jelaskan sumber pemasukan"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-xl" onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button
            disabled={busy || !nominal || Number(nominal) <= 0 || !deskripsi.trim()}
            onClick={submit}
            className="rounded-xl"
          >
            {busy ? (
              <>
                <Loader2 className="size-3.5 animate-spin mr-1.5" />
                Menyimpan…
              </>
            ) : (
              "Simpan"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LaporanSection() {
  const { txs } = useTransactions();

  const exportRekeningKoran = () => {
    let running = 0;
    const sorted = [...txs].sort(
      (a, b) => new Date(a.tanggal).getTime() - new Date(b.tanggal).getTime(),
    );
    const rows = sorted.map((t) => {
      const masuk = t.tipe === "masuk" ? Number(t.nominal) : 0;
      const keluar = t.tipe === "keluar" ? Number(t.nominal) : 0;
      running += masuk - keluar;
      return [
        tanggalSingkat(t.tanggal),
        `${t.kategori}${t.deskripsi ? ` — ${t.deskripsi}` : ""}`,
        masuk,
        keluar,
        running,
      ];
    });
    exportCsv(
      `rekening-koran-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Tanggal", "Keterangan", "Masuk", "Keluar", "Saldo"],
      rows,
    );
    toast.success("Rekening Koran diunduh");
  };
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

  return (
    <div className="space-y-6">
      <Card className="p-6 rounded-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold">Pemasukan vs Pengeluaran (6 Bulan)</h3>
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={exportRekeningKoran}
            disabled={txs.length === 0}
          >
            <Download className="size-4 mr-1.5" />
            Export Rekening Koran
          </Button>
        </div>
        <div className="h-72">
          <ResponsiveContainer>
            <BarChart data={[...byMonth].reverse().slice(-6)}>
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
          <Badge variant="secondary" className="rounded-full text-[10px]">
            {byMonth.length} bulan
          </Badge>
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

// ============== TAGIHAN (Bills CRUD) ==============
type BillRow = {
  id: string;
  judul: string;
  deskripsi: string | null;
  nominal: number;
  periode: string | null;
  due_date: string;
  target_user_id: string | null;
  status: string;
  created_at: string;
};
type WargaRow = { id: string; nama: string; blok_rumah: string | null };

function TagihanSection() {
  const [bills, setBills] = useState<BillRow[]>([]);
  const [paymentMap, setPaymentMap] = useState<
    Map<string, { lunas: number; pending: number; total: number }>
  >(new Map());
  const [wargaList, setWargaList] = useState<WargaRow[]>([]);
  const [open, setOpen] = useState(false);
  const [editFor, setEditFor] = useState<BillRow | null>(null);
  const [deleteFor, setDeleteFor] = useState<BillRow | null>(null);

  const reload = async () => {
    const [{ data: bs }, { data: ps }, { data: profs }, { data: roles }] = await Promise.all([
      supabase
        .from("bills")
        .select("id,judul,deskripsi,nominal,periode,due_date,target_user_id,status,created_at")
        .order("due_date", { ascending: true }),
      supabase.from("payments").select("bill_id,status"),
      supabase.from("profiles").select("id,nama,blok_rumah").eq("status", "active"),
      supabase.from("user_roles").select("user_id,role"),
    ]);
    setBills((bs ?? []) as unknown as BillRow[]);
    const stafIds = new Set(
      (roles ?? [])
        .filter((r: { role: string }) => r.role !== "warga")
        .map((r: { user_id: string }) => r.user_id),
    );
    setWargaList(((profs ?? []) as WargaRow[]).filter((p) => !stafIds.has(p.id)));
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
    const { data, error } = await supabase.from("bills").delete().eq("id", b.id).select("id");
    if (error) {
      toast.error(error.message);
      return;
    }
    if (!data || data.length === 0) {
      toast.error("Gagal menghapus tagihan", {
        description: "Anda mungkin tidak berwenang atau tagihan sudah tidak ada.",
      });
      return;
    }
    toast.success("Tagihan dihapus");
    setDeleteFor(null);
    void reload();
  };

  const wargaName = (id: string | null) =>
    id ? (wargaList.find((w) => w.id === id)?.nama ?? "—") : "Semua warga";
  const totalUnpaid = bills.reduce((s, b) => {
    const stat = paymentMap.get(b.id);
    if (b.target_user_id) return s + ((stat?.lunas ?? 0) === 0 ? Number(b.nominal) : 0);
    const unpaid = Math.max(wargaList.length - (stat?.lunas ?? 0), 0);
    return s + unpaid * Number(b.nominal);
  }, 0);
  const totalPending = Array.from(paymentMap.values()).reduce((s, v) => s + v.pending, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 rounded-2xl">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Tagihan Aktif
          </p>
          <p className="text-2xl font-extrabold mt-2">{bills.length}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Menunggu Verifikasi
          </p>
          <p className="text-2xl font-extrabold mt-2 text-warning-foreground">{totalPending}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Estimasi Belum Lunas
          </p>
          <p className="text-2xl font-extrabold mt-2 text-destructive">{rupiah(totalUnpaid)}</p>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <h3 className="font-bold tracking-tight">Daftar Tagihan</h3>
        <Button
          className="rounded-xl"
          onClick={() => {
            setEditFor(null);
            setOpen(true);
          }}
        >
          <Plus className="size-4 mr-1" />
          Buat Tagihan
        </Button>
      </div>

      <div className="space-y-3">
        {bills.length === 0 && (
          <EmptyState
            icon={FileText}
            title="Belum ada tagihan"
            description='Klik "Buat Tagihan" untuk membuat tagihan baru.'
          />
        )}
        {bills.map((b) => {
          const stat = paymentMap.get(b.id) ?? { lunas: 0, pending: 0, total: 0 };
          const target = b.target_user_id ? 1 : wargaList.length;
          return (
            <Card key={b.id} className="p-5 rounded-2xl">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold">{b.judul}</p>
                    <Badge
                      className={`rounded-md text-[10px] uppercase ${b.status === "approved" ? "bg-success/15 text-success" : b.status === "pending_approval" ? "bg-warning/15 text-warning-foreground" : "bg-secondary text-foreground/70"}`}
                    >
                      {b.status === "approved"
                        ? "Disetujui"
                        : b.status === "pending_approval"
                          ? "Menunggu"
                          : b.status}
                    </Badge>
                    <Badge variant="secondary" className="rounded-md text-[10px]">
                      {b.periode ?? "—"}
                    </Badge>
                    <Badge variant="outline" className="rounded-md text-[10px]">
                      {wargaName(b.target_user_id)}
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
                  <div className="flex gap-1 mt-2">
                    {/* Tagihan yang sudah disetujui dikunci untuk bendahara (segregation of
                        duties di RLS). Hanya tampilkan Edit selagi belum approved agar tidak
                        memicu error RLS yang membingungkan. */}
                    {b.status !== "approved" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-lg"
                        onClick={() => {
                          setEditFor(b);
                          setOpen(true);
                        }}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-lg text-destructive"
                      onClick={() => setDeleteFor(b)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-success/10 py-2">
                  <p className="text-[10px] uppercase text-success font-bold">Lunas</p>
                  <p className="text-sm font-bold text-success">
                    {stat.lunas} / {target}
                  </p>
                </div>
                <div className="rounded-lg bg-warning/10 py-2">
                  <p className="text-[10px] uppercase text-warning-foreground font-bold">Pending</p>
                  <p className="text-sm font-bold">{stat.pending}</p>
                </div>
                <div className="rounded-lg bg-secondary py-2">
                  <p className="text-[10px] uppercase text-muted-foreground font-bold">
                    Belum Bayar
                  </p>
                  <p className="text-sm font-bold">
                    {Math.max(target - stat.lunas - stat.pending, 0)}
                  </p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <BillFormDialog
        open={open}
        onOpenChange={setOpen}
        editFor={editFor}
        wargaList={wargaList}
        onSaved={reload}
      />

      <Dialog open={!!deleteFor} onOpenChange={(o) => !o && setDeleteFor(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Hapus tagihan?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Tagihan "<b>{deleteFor?.judul}</b>" akan dihapus permanen.
          </p>
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setDeleteFor(null)}>
              Batal
            </Button>
            <Button
              variant="destructive"
              className="rounded-xl"
              onClick={() => deleteFor && remove(deleteFor)}
            >
              Hapus
            </Button>
          </DialogFooter>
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
  const [periode, setPeriode] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [targetType, setTargetType] = useState<"all" | "blok" | "user">("all");
  const [targetBlok, setTargetBlok] = useState("");
  const [targetUser, setTargetUser] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editFor) {
      setJudul(editFor.judul);
      setDeskripsi(editFor.deskripsi ?? "");
      setNominal(String(editFor.nominal));
      setPeriode(editFor.periode ?? "");
      setDueDate(editFor.due_date);
      setTargetType(editFor.target_user_id ? "user" : "all");
      setTargetUser(editFor.target_user_id ?? "");
      setTargetBlok("");
    } else {
      setJudul("");
      setDeskripsi("");
      setNominal("");
      setPeriode("");
      setDueDate(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
      setTargetType("all");
      setTargetUser("");
      setTargetBlok("");
    }
  }, [editFor, open]);

  const bloks = Array.from(new Set(wargaList.map((w) => w.blok_rumah).filter(Boolean))) as string[];

  const submit = async () => {
    if (!judul.trim()) {
      toast.error("Judul tagihan wajib diisi");
      return;
    }
    if (!nominal || Number(nominal) <= 0) {
      toast.error("Nominal wajib diisi dan harus lebih dari 0");
      return;
    }
    if (!dueDate) {
      toast.error("Tanggal jatuh tempo wajib diisi");
      return;
    }
    if (targetType === "user" && !targetUser) {
      toast.error("Pilih warga terlebih dahulu");
      return;
    }
    if (targetType === "blok" && !targetBlok) {
      toast.error("Pilih blok terlebih dahulu");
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
            nominal: Number(nominal),
            periode: periode || null,
            due_date: dueDate,
            target_user_id: targetType === "user" ? targetUser || null : null,
          })
          .eq("id", editFor.id);
        if (error) throw error;
        toast.success("Tagihan diperbarui");
      } else {
        let targets: (string | null)[] = [null];
        if (targetType === "user") {
          if (!targetUser) throw new Error("Pilih warga terlebih dahulu");
          targets = [targetUser];
        } else if (targetType === "blok") {
          if (!targetBlok) throw new Error("Pilih blok terlebih dahulu");
          targets = wargaList.filter((w) => w.blok_rumah === targetBlok).map((w) => w.id);
          if (targets.length === 0) throw new Error("Tidak ada warga di blok ini");
        }
        const rows = targets.map((t) => ({
          judul,
          deskripsi: deskripsi || null,
          nominal: Number(nominal),
          periode: periode || null,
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
              isi: `${judul} — ${rupiah(Number(nominal))}. Jatuh tempo ${dueDate}.`,
              tipe: "info",
              link: "/admin",
            })),
          );
        }
        toast.success(`Tagihan dibuat untuk ${targets.length} warga`);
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
          <DialogTitle>{editFor ? "Edit Tagihan" : "Buat Tagihan Baru"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          <div>
            <Label>Judul</Label>
            <Input
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Iuran Kas Bulanan"
              className="mt-1.5 rounded-xl"
            />
          </div>
          <div>
            <Label>Deskripsi (opsional)</Label>
            <Textarea
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              className="mt-1.5 rounded-xl"
              rows={2}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Nominal (Rp)</Label>
              <Input
                type="number"
                value={nominal}
                onChange={(e) => setNominal(e.target.value)}
                className="mt-1.5 rounded-xl"
              />
            </div>
            <div>
              <Label>Periode</Label>
              <Input
                value={periode}
                onChange={(e) => setPeriode(e.target.value)}
                placeholder="Januari 2026"
                className="mt-1.5 rounded-xl"
              />
            </div>
          </div>
          <div>
            <Label>Jatuh Tempo</Label>
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1.5 rounded-xl"
            />
          </div>
          {!editFor && (
            <>
              <div>
                <Label>Target</Label>
                <Select
                  value={targetType}
                  onValueChange={(v: "all" | "blok" | "user") => setTargetType(v)}
                >
                  <SelectTrigger className="mt-1.5 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Seluruh warga</SelectItem>
                    <SelectItem value="blok">Per blok</SelectItem>
                    <SelectItem value="user">Warga tertentu</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {targetType === "blok" && (
                <div>
                  <Label>Pilih Blok</Label>
                  <Select value={targetBlok} onValueChange={setTargetBlok}>
                    <SelectTrigger className="mt-1.5 rounded-xl">
                      <SelectValue placeholder="Pilih blok…" />
                    </SelectTrigger>
                    <SelectContent>
                      {bloks.map((b) => (
                        <SelectItem key={b} value={b}>
                          {b}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {targetType === "user" && (
                <div>
                  <Label>Pilih Warga</Label>
                  <Select value={targetUser} onValueChange={setTargetUser}>
                    <SelectTrigger className="mt-1.5 rounded-xl">
                      <SelectValue placeholder="Pilih warga…" />
                    </SelectTrigger>
                    <SelectContent>
                      {wargaList.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          {w.nama} {w.blok_rumah ? `• ${w.blok_rumah}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
