import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { RequireRole } from "@/components/require-role";
import { DatePickerDDMMYYYY } from "@/components/date-picker-ddmmyyyy";
import { AppShell, type NavItem } from "@/components/app-shell";
import {
  rupiah,
  tanggalSingkat,
  waktuRelatif,
  formatDDMMYYYY,
  formatRibuan,
  parseRibuan,
} from "@/lib/format";
import {
  billStatus as computeBillStatus,
  myBills as filterMyBills,
  isBillOverdue,
} from "@/lib/bills";
import { useComplaintThread } from "@/hooks/use-complaint-thread";
import { getRtWargaList } from "@/lib/admin-users.functions";
import { updateWargaProfile } from "@/lib/warga-kk.functions";
import { printSuratPengantar } from "@/lib/printSurat";
import { toast } from "sonner";
import {
  Home,
  LayoutDashboard,
  Receipt,
  Megaphone,
  Bell,
  User,
  Wallet,
  CheckCircle2,
  Clock,
  AlertCircle,
  ChevronRight,
  Upload,
  Loader2,
  Sparkles,
  Plus,
  MessageSquare,
  MessageSquareWarning,
  Send,
  AlertTriangle,
  FileText,
  ClipboardList,
  Eye,
  Printer,
  Download,
  Heart,
  ShieldCheck,
  Image as ImageIcon,
  CreditCard,
  KeyRound,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { EmptyState } from "@/components/empty-state";
import { PageSkeleton } from "@/components/loading-skeletons";

export const Route = createFileRoute("/warga")({
  head: () => ({
    meta: [
      { title: "Warga RT 008/001 — WargaConnect" },
      { name: "description", content: "Tagihan, pengumuman, kas, dan keluhan untuk warga RT." },
    ],
  }),
  component: () => (
    <RequireRole allow={["warga"]}>
      <WargaApp />
    </RequireRole>
  ),
  errorComponent: ({ error, reset }) => (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <div className="size-14 rounded-2xl bg-destructive/10 text-destructive mx-auto flex items-center justify-center mb-4">
          <AlertTriangle className="size-6" />
        </div>
        <h2 className="text-lg font-semibold">Gagal memuat halaman Warga</h2>
        <p className="text-sm text-muted-foreground mt-1">{(error as Error).message}</p>
        <Button className="mt-4 rounded-xl" onClick={reset}>
          Coba Lagi
        </Button>
      </div>
    </div>
  ),
});

type TabKey = "home" | "pengumuman" | "layanan" | "iuran" | "pengaduan" | "profil";

type Bill = {
  id: string;
  judul: string;
  deskripsi: string | null;
  nominal: number;
  periode: string | null;
  due_date: string;
  created_at?: string;
  target_user_id: string | null;
  status: string;
};
type Payment = {
  id: string;
  bill_id: string;
  nominal: number;
  status: "pending" | "lunas" | "ditolak";
  bukti_url: string | null;
  verified_at: string | null;
  created_at: string;
};
type Announcement = {
  id: string;
  judul: string;
  isi: string;
  kategori: string;
  pinned: boolean;
  attachment_url?: string | null;
  tanggal_kegiatan?: string | null;
  created_at: string;
};

function isAnnouncementActive(a: { tanggal_kegiatan?: string | null }) {
  if (!a.tanggal_kegiatan) return true;
  const today = new Date().toISOString().split("T")[0];
  return a.tanggal_kegiatan >= today;
}
type Tx = { tipe: "masuk" | "keluar"; nominal: number; tanggal: string };
type Complaint = {
  id: string;
  judul: string;
  kategori: string;
  deskripsi: string;
  status: string;
  created_at: string;
};

function StatusBadge({ s }: { s: string }) {
  if (s === "lunas" || s === "approved")
    return (
      <Badge
        variant="outline"
        className="rounded-md text-[10px] uppercase font-bold border px-2 py-0.5 bg-emerald-500/10 text-emerald-600 border-emerald-200"
      >
        Disetujui
      </Badge>
    );
  if (s === "pending" || s === "pending_approval")
    return (
      <Badge
        variant="outline"
        className="rounded-md text-[10px] uppercase font-bold border px-2 py-0.5 bg-amber-500/10 text-amber-600 border-amber-200"
      >
        Pengajuan
      </Badge>
    );
  if (s === "ditolak" || s === "archived" || s === "rejected")
    return (
      <Badge
        variant="outline"
        className="rounded-md text-[10px] uppercase font-bold border px-2 py-0.5 bg-rose-500/10 text-rose-600 border-rose-200"
      >
        Ditolak
      </Badge>
    );
  return (
    <Badge
      variant="outline"
      className="rounded-md text-[10px] uppercase font-bold border px-2 py-0.5 bg-rose-500/10 text-rose-600 border-rose-200"
    >
      Belum Bayar
    </Badge>
  );
}

function KategoriBadge({ k }: { k: string }) {
  const key = (k || "").toLowerCase();
  const map: Record<string, { label: string; style: string }> = {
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

  const badgeInfo = map[key] || {
    label: k,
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
}

function WargaApp() {
  const { user, profile } = useAuth();
  const [tab, setTab] = useState<TabKey>("home");
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);

  const userId = user?.id;
  const reload = useCallback(async () => {
    if (!userId) return;
    const [b, p, a, t, c, wargaRes] = await Promise.all([
      supabase.from("bills").select("*").order("due_date", { ascending: true }),
      supabase.from("payments").select("*").eq("user_id", userId),
      supabase
        .from("announcements")
        .select("*")
        .order("pinned", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("finance_transactions")
        .select("tipe,nominal,tanggal")
        .order("tanggal", { ascending: true }),
      supabase
        .from("complaints")
        .select("id,judul,kategori,deskripsi,status,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      getRtWargaList(),
    ]);

    const activeWargaList = wargaRes ?? [];
    const totalWarga = activeWargaList.length > 0 ? activeWargaList.length : 1;
    const mappedBills = ((b.data ?? []) as unknown as Bill[]).map((bill) => ({
      ...bill,
      nominal: bill.target_user_id
        ? Number(bill.nominal)
        : Math.round(Number(bill.nominal) / totalWarga),
    }));
    setBills(mappedBills);
    setPayments((p.data ?? []) as Payment[]);
    const rawAnnouncements = (a.data ?? []) as Announcement[];
    const formattedAnnouncements = rawAnnouncements.map((item) => ({
      ...item,
      tanggal_kegiatan:
        item.tanggal_kegiatan || (item.created_at ? item.created_at.split("T")[0] : null),
    }));
    setAnnouncements(formattedAnnouncements);
    setTxs((t.data ?? []) as Tx[]);
    setComplaints((c.data ?? []) as Complaint[]);
    setLoading(false);
  }, [userId]);
  useEffect(() => {
    void reload();
  }, [reload]);

  // Realtime
  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel(`warga-rt-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bills" }, () => void reload())
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments", filter: `user_id=eq.${userId}` },
        () => void reload(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "announcements" },
        () => void reload(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "complaints", filter: `user_id=eq.${userId}` },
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
  }, [userId, reload]);

  const myBills = useMemo(() => filterMyBills(bills, userId), [bills, userId]);

  const billStatus = (id: string): "lunas" | "pending" | "ditolak" | "belum" =>
    computeBillStatus(id, payments);

  const totalBelum = myBills
    .filter((b) => billStatus(b.id) !== "lunas")
    .reduce((s, b) => s + Number(b.nominal), 0);
  const totalLunas = myBills.filter((b) => billStatus(b.id) === "lunas").length;

  const nav: NavItem[] = [
    { key: "home", label: "Beranda", icon: LayoutDashboard },
    { key: "pengumuman", label: "Pengumuman", icon: Megaphone },
    { key: "layanan", label: "Layanan", icon: ClipboardList },
    { key: "iuran", label: "Iuran Warga", icon: Receipt },
    { key: "pengaduan", label: "Pengaduan", icon: MessageSquareWarning },
    { key: "profil", label: "Profil", icon: User },
  ];

  if (loading) {
    return (
      <AppShell
        role="warga"
        roleLabel="Warga RT 008/001"
        accentColor="bg-primary"
        nav={nav}
        activeKey={tab}
        onNavChange={(k) => setTab(k as TabKey)}
      >
        <PageSkeleton />
      </AppShell>
    );
  }

  return (
    <AppShell
      role="warga"
      roleLabel="Warga RT 008/001"
      accentColor="bg-primary"
      nav={nav}
      activeKey={tab}
      onNavChange={(k) => setTab(k as TabKey)}
    >
      {tab === "home" && (
        <HomeTab
          totalBelum={totalBelum}
          totalLunas={totalLunas}
          txs={txs}
          announcements={announcements}
          onPay={() => setTab("iuran")}
        />
      )}
      {tab === "pengumuman" && <InfoTab list={announcements} />}
      {tab === "layanan" && <LayananTab userId={userId!} profile={profile} />}
      {tab === "iuran" && (
        <TagihanTab
          bills={myBills}
          payments={payments}
          billStatus={billStatus}
          userId={userId!}
          onChanged={reload}
        />
      )}
      {tab === "pengaduan" && <PengaduanTab complaints={complaints} />}
      {tab === "profil" && (
        <ProfilTab profile={profile} email={user?.email ?? ""} onReload={reload} />
      )}
    </AppShell>
  );
}

function HomeTab({
  totalBelum,
  totalLunas,
  txs,
  announcements,
  onPay,
}: {
  totalBelum: number;
  totalLunas: number;
  txs: Tx[];
  announcements: Announcement[];
  onPay: () => void;
}) {
  const activeAnnouncements = useMemo(
    () => announcements.filter(isAnnouncementActive),
    [announcements],
  );
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);

  // Build month options from transactions
  const monthOptions = useMemo(() => {
    const months = new Set<string>();
    txs.forEach((t) => {
      const d = new Date(t.tanggal);
      months.add(`${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`);
    });
    return Array.from(months).sort().reverse();
  }, [txs]);

  // Group masuk per bulan
  const chartData = useMemo(() => {
    const map = new Map<string, { masuk: number; keluar: number }>();
    txs.forEach((t) => {
      const d = new Date(t.tanggal);
      const k = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
      const cur = map.get(k) ?? { masuk: 0, keluar: 0 };
      if (t.tipe === "masuk") cur.masuk += Number(t.nominal);
      else cur.keluar += Number(t.nominal);
      map.set(k, cur);
    });
    let entries = Array.from(map.entries());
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

  const kasTotal = txs.reduce(
    (s, t) => s + (t.tipe === "masuk" ? Number(t.nominal) : -Number(t.nominal)),
    0,
  );

  const monthLabel = (key: string) => {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m, 1).toLocaleString("id-ID", { month: "long", year: "numeric" });
  };

  return (
    <div className="space-y-5">
      <Card className="rounded-3xl p-6 bg-primary text-primary-foreground shadow-glow border-0 relative overflow-hidden">
        <div className="absolute -top-16 -right-16 size-48 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-20 -left-10 size-40 rounded-full bg-white/10 blur-2xl" />
        <div className="relative">
          <p className="text-xs font-medium text-primary-foreground/70 uppercase tracking-wider">
            Total Tagihan Aktif
          </p>
          <p className="text-3xl font-extrabold mt-2 tracking-tight">{rupiah(totalBelum)}</p>
          <p className="text-xs text-primary-foreground/70 mt-1">
            {totalLunas} tagihan sudah lunas bulan ini
          </p>
          <button
            onClick={onPay}
            className="mt-5 w-full rounded-2xl bg-white/15 backdrop-blur p-3 flex items-center justify-between hover:bg-white/25 transition"
          >
            <span className="text-sm font-semibold">Lihat & Bayar Tagihan</span>
            <ChevronRight className="size-4" />
          </button>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Wallet className="size-3.5" /> Total Saldo Kas RT 008/001
          </div>
          <p className="text-lg font-bold mt-1">{rupiah(kasTotal)}</p>
        </Card>
        <Card className="p-4 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Sparkles className="size-3.5" /> Pengumuman RT 008/001
          </div>
          <p className="text-lg font-bold mt-1">{activeAnnouncements.length} aktif</p>
        </Card>
      </div>

      <Card className="p-5 rounded-3xl">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div>
            <h3 className="font-bold tracking-tight">Kas Bulanan RT 008/001</h3>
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
        <div className="h-48">
          {chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
              Belum ada data kas.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="label" stroke="var(--color-muted-foreground)" fontSize={10} />
                <YAxis
                  stroke="var(--color-muted-foreground)"
                  fontSize={10}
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

      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold tracking-tight">Pengumuman Terbaru RT 008/001 (3 Terbaru)</h3>
        </div>
        <Card className="rounded-2xl overflow-hidden border">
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
              <tbody className="divide-y">
                {activeAnnouncements.slice(0, 3).map((a, i) => (
                  <tr key={a.id} className="hover:bg-secondary/20 transition">
                    <td className="py-3 px-3 text-center text-muted-foreground font-medium text-xs align-middle">
                      {i + 1}
                    </td>
                    <td className="py-3 px-3 text-left text-muted-foreground whitespace-nowrap text-xs align-middle">
                      {formatDDMMYYYY(a.tanggal_kegiatan)}
                    </td>
                    <td className="py-3 px-3 text-left whitespace-nowrap align-middle">
                      <KategoriBadge k={a.kategori} />
                    </td>
                    <td className="py-3 px-3 text-left align-middle">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-foreground leading-tight line-clamp-2 break-words [overflow-wrap:anywhere]">
                          {a.judul}
                        </p>
                        {a.pinned && (
                          <Badge variant="secondary" className="rounded-md text-[10px] shrink-0">
                            Disematkan
                          </Badge>
                        )}
                      </div>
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
                        className="rounded-lg h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                        title="Lihat Detail"
                        onClick={() => setSelectedAnnouncement(a)}
                      >
                        <Eye className="size-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
                {activeAnnouncements.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12">
                      <EmptyState
                        icon={Megaphone}
                        title="Belum ada pengumuman"
                        description="Pengumuman dari pengurus akan muncul di sini."
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      <AnnouncementDialog
        selected={selectedAnnouncement}
        onClose={() => setSelectedAnnouncement(null)}
      />
    </div>
  );
}

/* ── Layanan Tab (NEW) ── */
type LayananRequest = {
  id: string;
  jenis_layanan: string;
  keterangan: string | null;
  tanggal: string;
  status: string;
  created_at: string;
};

const LAYANAN_CATEGORIES = [
  {
    id: "kependudukan",
    title: "Administrasi Kependudukan",
    icon: User,
    desc: "Pengantar pembuatan KTP-el, Kartu Keluarga (KK), Kartu Identitas Anak (KIA), serta pendaftaran warga baru atau pindahan.",
    subtypes: [
      "Pengantar KTP-el",
      "Pengantar Kartu Keluarga (KK)",
      "Pengantar Kartu Identitas Anak (KIA)",
      "Pendaftaran Warga Baru / Pindahan",
    ],
  },
  {
    id: "sipil",
    title: "Pencatatan Sipil",
    icon: FileText,
    desc: "Pengantar untuk penerbitan Akta Kelahiran, Akta Kematian, Akta Pernikahan, dan Akta Perceraian.",
    subtypes: [
      "Pengantar Akta Kelahiran",
      "Pengantar Akta Kematian",
      "Pengantar Akta Pernikahan",
      "Pengantar Akta Perceraian",
    ],
  },
  {
    id: "domisili",
    title: "Keterangan Domisili",
    icon: Home,
    desc: "Surat keterangan tempat tinggal untuk urusan perbankan, lamaran kerja, atau pembukaan usaha lokal.",
    subtypes: [
      "Surat Keterangan Tempat Tinggal (Perbankan)",
      "Surat Keterangan Tempat Tinggal (Lamaran Kerja)",
      "Surat Keterangan Tempat Tinggal (Pembukaan Usaha)",
    ],
  },
  {
    id: "sktm",
    title: "Surat Keterangan Tidak Mampu (SKTM)",
    icon: Heart,
    desc: "Dokumen awal untuk mengajukan bantuan sosial, beasiswa pendidikan, atau jaminan kesehatan gratis.",
    subtypes: [
      "SKTM (Bantuan Sosial)",
      "SKTM (Beasiswa Pendidikan)",
      "SKTM (Jaminan Kesehatan / BPJS)",
    ],
  },
];

const statusStyle = (s: string) => {
  if (s === "disetujui") return "bg-emerald-500/10 text-emerald-600 border-emerald-200";
  if (s === "ditolak") return "bg-rose-500/10 text-rose-600 border-rose-200";
  return "bg-amber-500/10 text-amber-600 border-amber-200";
};

function SuratPengantarModal({
  item,
  profile,
  onClose,
}: {
  item: LayananRequest | null;
  profile?: Record<string, unknown> | null;
  onClose: () => void;
}) {
  const [noKK, setNoKK] = useState<string>(profile?.no_kk || "—");

  useEffect(() => {
    if (profile?.nik) {
      supabase
        .from("data_warga" as never)
        .select("no_kk")
        .eq("nik", profile.nik)
        .maybeSingle()
        .then(({ data }) => {
          if ((data as never)?.no_kk) setNoKK((data as never).no_kk);
        });
    }
  }, [profile]);

  if (!item) return null;
  const isApproved = item.status === "disetujui";
  const tanggalFormat = item.created_at ? formatDDMMYYYY(item.created_at.split("T")[0]) : "-";

  const handlePrint = () => {
    if (!item) return;
    printSuratPengantar({
      id: item.id,
      nama: profile?.nama,
      nik: profile?.nik,
      no_kk: noKK || profile?.no_kk,
      no_hp: profile?.no_hp,
      blok_rumah: profile?.blok_rumah,
      tanggal_lahir: profile?.tanggal_lahir,
      jenis_kelamin: profile?.jenis_kelamin,
      pekerjaan: profile?.pekerjaan,
      emergency_contact: profile?.emergency_contact,
      jenis_layanan: item.jenis_layanan,
      keterangan: item.keterangan,
      created_at: item.created_at,
      status: item.status,
    });
  };

  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="flex flex-row items-center justify-between pb-2 border-b">
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <ClipboardList className="size-5 text-foreground" />
            Detail & Surat Pengantar Layanan
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 pt-2">
          {/* Status Banner */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/30 border">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground font-medium">Status Pengajuan:</span>
              <Badge
                variant="outline"
                className={`rounded-md text-[10px] uppercase font-bold border px-2.5 py-0.5 ${statusStyle(item.status)}`}
              >
                {item.status}
              </Badge>
            </div>
            <span className="text-xs text-muted-foreground">Diajukan: {tanggalFormat}</span>
          </div>

          {/* Official Document Card */}
          <div className="p-6 rounded-2xl border bg-card space-y-6 shadow-sm relative overflow-hidden">
            {/* Header / Kop Surat */}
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

            {/* Title & Number */}
            <div className="text-center space-y-0.5">
              <h4 className="font-bold text-base underline uppercase tracking-tight text-foreground">
                SURAT PENGANTAR RT
              </h4>
              <p className="text-xs text-muted-foreground font-mono">ID Dokumen: {item.id}</p>
            </div>

            {/* Body */}
            <div className="text-sm space-y-4 leading-relaxed text-foreground/90">
              <p>
                Yang bertanda tangan di bawah ini Pengurus RT 008 / RW 001, Kelurahan Cilandak,
                Kecamatan Pasar Minggu, menerangkan bahwa:
              </p>

              <div className="grid grid-cols-[auto_1fr] gap-y-2 gap-x-3 text-xs bg-secondary/20 p-4 rounded-xl border font-mono">
                <span className="text-muted-foreground font-sans">Nama Pemohon (Sesuai KTP)</span>
                <span className="font-semibold text-foreground">: {profile?.nama || "—"}</span>

                <span className="text-muted-foreground font-sans">
                  Nomor Induk Kependudukan (NIK)
                </span>
                <span className="font-semibold text-foreground">: {profile?.nik || "—"}</span>

                <span className="text-muted-foreground font-sans">Nomor Kartu Keluarga (KK)</span>
                <span className="font-semibold text-foreground">: {noKK || "—"}</span>

                <span className="text-muted-foreground font-sans">Nomor Telepon / WhatsApp</span>
                <span className="font-semibold text-foreground">: {profile?.no_hp || "—"}</span>

                <span className="text-muted-foreground font-sans">Nomor Rumah</span>
                <span className="font-semibold text-foreground">
                  : {profile?.blok_rumah ? `Blok ${profile.blok_rumah}, RT 008/001` : "—"}
                </span>

                <span className="text-muted-foreground font-sans">Tanggal Lahir</span>
                <span className="font-semibold text-foreground">
                  : {profile?.tanggal_lahir ? formatDDMMYYYY(profile.tanggal_lahir) : "—"}
                </span>

                <span className="text-muted-foreground font-sans">Jenis Kelamin</span>
                <span className="font-semibold text-foreground">
                  : {profile?.jenis_kelamin || "—"}
                </span>

                <span className="text-muted-foreground font-sans">Pekerjaan</span>
                <span className="font-semibold text-foreground">: {profile?.pekerjaan || "—"}</span>

                <span className="text-muted-foreground font-sans">Kontak Darurat</span>
                <span className="font-semibold text-foreground">
                  : {profile?.emergency_contact || "—"}
                </span>
              </div>

              <p>
                Bahwa nama yang bersangkutan di atas adalah benar warga RT 008/001 dan memohon
                diberikan Surat Pengantar untuk keperluan:
              </p>

              <div className="p-3.5 rounded-xl bg-secondary/30 border border-border space-y-1">
                <p className="font-bold text-foreground text-xs uppercase tracking-wide">
                  {item.jenis_layanan}
                </p>
                <p className="text-xs text-foreground/90 break-words [overflow-wrap:anywhere]">
                  {item.keterangan || "Layanan administrasi lingkungan RT 008/001"}
                </p>
              </div>

              <p className="text-xs text-muted-foreground">
                Demikian Surat Pengantar ini dibuat untuk dapat dipergunakan sebagaimana mestinya.
              </p>
            </div>

            {/* Signature & Digital Stamp */}
            <div className="pt-4 border-t flex items-end justify-between">
              <div className="space-y-1 text-[10px] text-muted-foreground">
                <div className="flex items-center gap-1 text-foreground/80 font-semibold">
                  <CheckCircle2 className="size-3.5 text-foreground" /> Terverifikasi Sistem Digital
                  RT
                </div>
                <p className="font-mono">ID Dokumen: {item.id}</p>
              </div>

              <div className="text-center space-y-2 min-w-[180px]">
                <p className="text-xs text-muted-foreground">Jakarta, {tanggalFormat}</p>
                <p className="text-xs font-semibold text-foreground">Ketua RT 008 / RW 001</p>

                {isApproved ? (
                  <div className="my-1 flex justify-center items-center h-14">
                    <img
                      src="/ttd_rt.png"
                      alt="Tanda Tangan RT"
                      className="h-12 object-contain mx-auto"
                    />
                  </div>
                ) : (
                  <div className="my-1 p-2 rounded-xl bg-secondary/30 border border-border text-muted-foreground text-center text-[10px] italic">
                    (Menunggu Persetujuan RT)
                  </div>
                )}

                <p className="text-xs font-bold underline text-foreground">Bpk. Budi Santoso</p>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="flex items-center justify-between gap-2 mt-4 pt-2 border-t">
          <Button variant="outline" className="rounded-xl" onClick={onClose}>
            Tutup
          </Button>
          {isApproved && (
            <Button className="rounded-xl" onClick={handlePrint}>
              <Printer className="size-4 mr-1.5" /> Unduh / Cetak Surat
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LayananTab({
  userId,
  profile,
}: {
  userId: string;
  profile?: Record<string, unknown> | null;
}) {
  const [items, setItems] = useState<LayananRequest[]>([]);
  const [open, setOpen] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState(LAYANAN_CATEGORIES[0].id);
  const [subjenis, setSubjenis] = useState(LAYANAN_CATEGORIES[0].subtypes[0]);
  const [keterangan, setKeterangan] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedLayanan, setSelectedLayanan] = useState<LayananRequest | null>(null);
  const [isCategoryLocked, setIsCategoryLocked] = useState(false);

  const selectedCat = useMemo(
    () => LAYANAN_CATEGORIES.find((c) => c.id === selectedCatId) || LAYANAN_CATEGORIES[0],
    [selectedCatId],
  );

  const reload = useCallback(async () => {
    const { data } = await supabase
      .from("data_warga" as never)
      .select("id,jenis_layanan,keterangan,tanggal,status,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    setItems((data ?? []) as unknown as LayananRequest[]);
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openForCategory = (cat: (typeof LAYANAN_CATEGORIES)[0]) => {
    setSelectedCatId(cat.id);
    setSubjenis(cat.subtypes[0]);
    setKeterangan("");
    setIsCategoryLocked(true);
    setOpen(true);
  };

  const openGeneral = () => {
    setSelectedCatId(LAYANAN_CATEGORIES[0].id);
    setSubjenis(LAYANAN_CATEGORIES[0].subtypes[0]);
    setKeterangan("");
    setIsCategoryLocked(false);
    setOpen(true);
  };

  const submit = async () => {
    if (!keterangan.trim()) {
      toast.error("Keterangan wajib diisi");
      return;
    }
    setBusy(true);
    const fullJenis = `${selectedCat.title} - ${subjenis}`;
    const { error } = await supabase.from("data_warga" as never).insert({
      user_id: userId,
      jenis_layanan: fullJenis,
      keterangan,
    });
    setBusy(false);
    if (error) {
      toast.error("Gagal mengajukan", { description: (error as Error).message });
      return;
    }
    toast.success("Pengajuan layanan terkirim ke Pengurus RT");
    setKeterangan("");
    setOpen(false);
    void reload();
  };

  const statusStyle = (s: string) => {
    if (s === "disetujui") return "bg-emerald-500/10 text-emerald-600 border-emerald-200";
    if (s === "ditolak") return "bg-rose-500/10 text-rose-600 border-rose-200";
    return "bg-amber-500/10 text-amber-600 border-amber-200";
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Layanan</h2>
        </div>
        <Button size="sm" className="rounded-xl" onClick={openGeneral}>
          <Plus className="size-3.5 mr-1" /> Ajukan Layanan
        </Button>
      </div>

      {/* 4 Category Cards matching Landing Page Foto 1 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {LAYANAN_CATEGORIES.map((cat) => {
          const IconComp = cat.icon;
          return (
            <Card
              key={cat.id}
              className="p-6 rounded-2xl border bg-card hover:border-primary/40 transition cursor-pointer flex flex-col justify-between group shadow-sm hover:shadow-md"
              onClick={() => openForCategory(cat)}
            >
              <div className="space-y-3">
                <div className="size-11 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                  <IconComp className="size-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-foreground leading-snug">{cat.title}</h3>
                  <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{cat.desc}</p>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t flex items-center justify-between">
                <span className="text-[11px] font-semibold text-primary flex items-center">
                  Ajukan{" "}
                  <ChevronRight className="size-3.5 ml-1 group-hover:translate-x-0.5 transition-transform" />
                </span>
                <Badge
                  variant="secondary"
                  className="rounded-md text-[9px] uppercase tracking-wider font-bold"
                >
                  {cat.subtypes.length} Opsi Layanan
                </Badge>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Riwayat Pengajuan Layanan Table */}
      <div className="space-y-3 pt-2">
        <h3 className="font-bold text-base tracking-tight">Riwayat Pengajuan Layanan</h3>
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
              <tbody className="divide-y">
                {items.map((it, i) => (
                  <tr
                    key={it.id}
                    className="hover:bg-secondary/20 transition cursor-pointer"
                    onClick={() => setSelectedLayanan(it)}
                  >
                    <td className="py-3 px-4 text-center text-xs font-mono text-muted-foreground align-middle whitespace-nowrap">
                      {i + 1}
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
                    <td className="py-3 px-4 text-center text-xs text-muted-foreground whitespace-nowrap align-middle">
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
                        title="Belum ada pengajuan"
                        description="Klik salah satu layanan di atas untuk mengajukan."
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Ajukan Layanan Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              {isCategoryLocked ? `Ajukan ${selectedCat.title}` : "Ajukan Layanan Administrasi"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-1">
            {!isCategoryLocked && (
              <div>
                <Label className="text-xs font-semibold">Kategori Layanan Utama</Label>
                <select
                  value={selectedCatId}
                  onChange={(e) => {
                    setSelectedCatId(e.target.value);
                    const cat = LAYANAN_CATEGORIES.find((c) => c.id === e.target.value);
                    if (cat) setSubjenis(cat.subtypes[0]);
                  }}
                  className="mt-1.5 w-full border rounded-xl px-3 py-2 text-sm font-medium bg-background text-foreground"
                >
                  {LAYANAN_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <Label className="text-xs font-semibold">Pilih Spesifikasi / Sub-Jenis Surat</Label>
              <select
                value={subjenis}
                onChange={(e) => setSubjenis(e.target.value)}
                className="mt-1.5 w-full border rounded-xl px-3 py-2 text-sm bg-background"
              >
                {selectedCat.subtypes.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label className="text-xs font-semibold">Keperluan / Keterangan Tambahan</Label>
              <Textarea
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                className="mt-1.5 rounded-xl text-sm"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter className="mt-2">
            <Button variant="outline" className="rounded-xl" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button disabled={busy || !keterangan.trim()} onClick={submit} className="rounded-xl">
              {busy ? "Mengirim…" : "Kirim Pengajuan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail / Official Document Modal */}
      <SuratPengantarModal
        item={selectedLayanan}
        profile={profile}
        onClose={() => setSelectedLayanan(null)}
      />
    </div>
  );
}

function TagihanTab({
  bills,
  payments,
  billStatus,
  userId,
  onChanged,
}: {
  bills: Bill[];
  payments: Payment[];
  billStatus: (id: string) => string;
  userId: string;
  onChanged: () => Promise<void>;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Iuran Warga</h2>
      </div>
      <Card className="rounded-2xl overflow-hidden border mt-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] table-fixed text-sm">
            <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
              <tr>
                <th className="py-3 px-3 w-[6%] text-center font-semibold whitespace-nowrap">Id</th>
                <th className="py-3 px-3 w-[22%] text-left font-semibold">Jenis Iuran</th>
                <th className="py-3 px-3 w-[32%] text-left font-semibold">Keterangan</th>
                <th className="py-3 px-3 w-[16%] text-left font-semibold whitespace-nowrap">
                  Tanggal
                </th>
                <th className="py-3 px-3 w-[12%] text-right font-semibold whitespace-nowrap">
                  Nominal
                </th>
                <th className="py-3 px-3 w-[12%] text-center font-semibold whitespace-nowrap">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {bills.map((b, i) => {
                const status = billStatus(b.id);
                const lastPayment = payments.find((p) => p.bill_id === b.id);
                const overdue = isBillOverdue(b.due_date);
                return (
                  <tr key={b.id} className="hover:bg-secondary/20 transition">
                    <td className="py-3 px-3 text-center font-mono text-xs text-muted-foreground align-middle whitespace-nowrap">
                      {i + 1}
                    </td>
                    <td className="py-3 px-3 text-left align-middle">
                      <p className="font-semibold text-foreground leading-tight text-xs break-words">
                        {b.judul}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-left text-muted-foreground text-xs align-middle">
                      <p className="line-clamp-2 leading-relaxed break-words">
                        {b.periode || b.deskripsi || "Iuran Warga RT 008"}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-left text-muted-foreground whitespace-nowrap text-xs align-middle">
                      <span>
                        {b.due_date
                          ? formatDDMMYYYY(b.due_date)
                          : b.created_at
                            ? formatDDMMYYYY(b.created_at.split("T")[0])
                            : "-"}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-xs text-foreground align-middle whitespace-nowrap">
                      {rupiah(Number(b.nominal))}
                    </td>
                    <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                      <UploadBuktiDialog
                        bill={b}
                        userId={userId}
                        existing={lastPayment}
                        onDone={onChanged}
                      >
                        <button
                          type="button"
                          className="cursor-pointer inline-flex items-center justify-center hover:opacity-80 transition-opacity"
                          title="Klik untuk bayar / lihat detail"
                        >
                          <StatusBadge s={status} />
                        </button>
                      </UploadBuktiDialog>
                    </td>
                  </tr>
                );
              })}
              {bills.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12">
                    <EmptyState
                      icon={Receipt}
                      title="Tidak ada tagihan aktif"
                      description="Tagihan baru akan muncul di sini."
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

function UploadBuktiDialog({
  bill,
  userId,
  existing,
  onDone,
  children,
}: {
  bill: Bill;
  userId: string;
  existing?: Payment;
  onDone: () => Promise<void>;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [catatan, setCatatan] = useState("");
  const [nominal, setNominal] = useState<string>(formatRibuan(bill.nominal));
  const fileRef = useRef<HTMLInputElement>(null);
  const [rtInfo, setRtInfo] = useState<{
    nama?: string;
    alamat?: string;
    rekening?: { bank?: string; no?: string; an?: string };
  } | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("settings")
        .select("value")
        .eq("key", "rt_info")
        .maybeSingle();
      if (data?.value) {
        setRtInfo(data.value as never);
      }
    })();
  }, []);

  const overdue = isBillOverdue(bill.due_date);

  const submit = async () => {
    const numNominal = parseRibuan(nominal);
    const file = fileRef.current?.files?.[0];
    if (!file && !existing?.bukti_url) {
      toast.error("Pilih foto bukti transfer terlebih dahulu");
      return;
    }
    setBusy(true);
    try {
      let bukti_url: string | null = existing?.bukti_url ?? null;
      if (file) {
        const path = `${userId}/${bill.id}-${Date.now()}-${file.name}`;
        const { error: upErr } = await supabase.storage
          .from("bukti-pembayaran")
          .upload(path, file, { upsert: true });
        if (upErr) throw upErr;
        bukti_url = path;
      }
      if (existing) {
        const { data, error } = await supabase
          .from("payments")
          .update({
            nominal: numNominal,
            bukti_url,
            status: "pending",
            catatan: catatan.trim() || null,
          })
          .eq("id", existing.id)
          .select();
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("payments")
          .insert({
            bill_id: bill.id,
            user_id: userId,
            nominal: numNominal,
            bukti_url,
            status: "pending",
            catatan: catatan.trim() || null,
          })
          .select();
        if (error) throw error;
      }
      toast.success("Bukti pembayaran berhasil dikirim");
      setOpen(false);
      await onDone();
    } catch (e: unknown) {
      toast.error("Gagal mengirim bukti", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children ?? (
          <Button size="sm" className="rounded-xl">
            <Upload className="size-3.5 mr-1" />
            {existing ? "Kirim Ulang" : "Bayar"}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Unggah Bukti Pembayaran</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="rounded-xl bg-secondary p-3 text-sm">
            <p className="font-semibold">{bill.judul}</p>
            <p className="text-muted-foreground text-xs mt-0.5">
              Transfer ke{" "}
              <b>
                {rtInfo?.rekening?.bank
                  ? `${rtInfo.rekening.bank} ${rtInfo.rekening.no || ""}`.trim()
                  : "BCA 1234567890"}
              </b>{" "}
              a/n {rtInfo?.rekening?.an || "Kas RT"}
            </p>
          </div>
          <div>
            <Label>Nominal Transfer (Rp)</Label>
            <Input
              type="text"
              inputMode="numeric"
              value={nominal}
              onChange={(e) => setNominal(formatRibuan(e.target.value))}
              className="mt-1.5 rounded-xl"
            />
          </div>
          <div>
            <Label>Bukti Transfer (foto)</Label>
            <Input ref={fileRef} type="file" accept="image/*" className="mt-1.5 rounded-xl" />
          </div>
          <div>
            <Label>Catatan (opsional)</Label>
            <Textarea
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="mt-1.5 rounded-xl"
              rows={2}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">
            Batal
          </Button>
          <Button disabled={busy} onClick={submit} className="rounded-xl">
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin mr-2" />
                Mengirim…
              </>
            ) : (
              "Kirim Bukti"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AnnouncementDialog({
  selected,
  onClose,
}: {
  selected: Announcement | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!selected} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl max-h-[85vh] overflow-y-auto max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] text-muted-foreground">
              {selected && formatDDMMYYYY(selected.tanggal_kegiatan)}
            </span>
          </div>
          <DialogTitle className="text-lg leading-tight break-words [overflow-wrap:anywhere]">
            {selected?.judul}
          </DialogTitle>
        </DialogHeader>
        <div className="mt-4 space-y-4">
          {selected?.attachment_url && (
            <div className="w-full overflow-hidden rounded-xl border max-w-full">
              <img
                src={
                  supabase.storage.from("pengumuman").getPublicUrl(selected.attachment_url).data
                    .publicUrl
                }
                alt={selected?.judul}
                className="w-full h-auto max-h-[55vh] object-contain rounded-xl"
              />
            </div>
          )}
          <p className="text-sm text-foreground/90 whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
            {selected?.isi}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function InfoTab({ list }: { list: Announcement[] }) {
  const [selected, setSelected] = useState<Announcement | null>(null);
  const activeList = useMemo(() => list.filter(isAnnouncementActive), [list]);

  const getPublicUrl = (path: string | null) => {
    if (!path) return null;
    if (path.startsWith("http")) return path;
    const { data } = supabase.storage.from("pengumuman").getPublicUrl(path);
    return data.publicUrl;
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Pengumuman</h2>
      </div>

      <Card className="rounded-2xl overflow-hidden border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] table-fixed text-sm border-collapse">
            <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
              <tr>
                <th className="py-3 px-4 w-[5%] text-center font-semibold whitespace-nowrap">Id</th>
                <th className="py-3 px-4 w-[20%] text-left font-semibold">Judul</th>
                <th className="py-3 px-4 w-[53%] text-left font-semibold">Keterangan</th>
                <th className="py-3 px-4 w-[10%] text-center font-semibold whitespace-nowrap">
                  Foto
                </th>
                <th className="py-3 px-4 w-[12%] text-center font-semibold whitespace-nowrap">
                  Tanggal
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {activeList.map((a, i) => {
                const fotoUrl = getPublicUrl(a.attachment_url ?? null);
                return (
                  <tr
                    key={a.id}
                    className="hover:bg-secondary/20 transition cursor-pointer"
                    onClick={() => setSelected(a)}
                  >
                    <td className="py-3 px-4 text-center text-xs font-mono text-muted-foreground align-middle whitespace-nowrap">
                      {i + 1}
                    </td>
                    <td className="py-3 px-4 font-semibold text-foreground align-middle text-xs">
                      <div className="flex items-center gap-2">
                        <span className="leading-tight line-clamp-2 break-words [overflow-wrap:anywhere]">
                          {a.judul}
                        </span>
                        {a.pinned && (
                          <Badge variant="secondary" className="rounded-md text-[10px] shrink-0">
                            Disematkan
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-muted-foreground text-xs align-middle">
                      <p className="line-clamp-2 leading-relaxed break-words [overflow-wrap:anywhere]">
                        {a.isi}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-center align-middle">
                      {fotoUrl ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg h-8 px-2 text-xs text-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelected(a);
                          }}
                        >
                          <ImageIcon className="size-3.5 mr-1" /> View
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center text-xs text-muted-foreground whitespace-nowrap align-middle">
                      {a.tanggal_kegiatan
                        ? formatDDMMYYYY(a.tanggal_kegiatan)
                        : formatDDMMYYYY(a.created_at?.split("T")[0])}
                    </td>
                  </tr>
                );
              })}
              {activeList.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-xs text-muted-foreground">
                    <EmptyState
                      icon={Megaphone}
                      title="Belum ada pengumuman"
                      description="Pengumuman dari pengurus RT 008/001 akan muncul di sini."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <AnnouncementDialog selected={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function ProfilTab({
  profile,
  email,
  onReload,
}: {
  profile: Record<string, unknown> | null;
  email: string;
  onReload?: () => void;
}) {
  const [form, setForm] = useState({
    nama: profile?.nama ?? "",
    no_hp: profile?.no_hp ?? "",
    blok_rumah: profile?.blok_rumah ?? "",
    jenis_kelamin: profile?.jenis_kelamin ?? "Laki-laki",
    tanggal_lahir: profile?.tanggal_lahir ?? "",
    pekerjaan: profile?.pekerjaan ?? "",
    emergency_contact: profile?.emergency_contact ?? "",
    avatar_url: profile?.avatar_url ?? "",
  });
  const [noKK, setNoKK] = useState<string>("—");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile) {
      setForm({
        nama: profile.nama ?? "",
        no_hp: profile.no_hp ?? "",
        blok_rumah: profile.blok_rumah ?? "",
        jenis_kelamin: profile.jenis_kelamin ?? "Laki-laki",
        tanggal_lahir: profile.tanggal_lahir ?? "",
        pekerjaan: profile.pekerjaan ?? "",
        emergency_contact: profile.emergency_contact ?? "",
        avatar_url: profile.avatar_url ?? "",
      });

      if (profile.nik) {
        supabase
          .from("data_warga" as never)
          .select("no_kk")
          .eq("nik", profile.nik)
          .maybeSingle()
          .then(({ data }) => {
            if ((data as never)?.no_kk) setNoKK((data as never).no_kk);
          });
      }
    }
  }, [profile]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateWargaProfile({ data: form });
      toast.success("Profil warga berhasil diperbarui!");
      if (onReload) onReload();
    } catch (err: unknown) {
      toast.error("Gagal menyimpan profil", { description: (err as Error)?.message });
    } finally {
      setBusy(false);
    }
  };

  const [passwordBaru, setPasswordBaru] = useState("");
  const [konfirmasiPassword, setKonfirmasiPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordBaru.length < 6) {
      toast.error("Kata sandi minimal 6 karakter");
      return;
    }
    if (passwordBaru !== konfirmasiPassword) {
      toast.error("Konfirmasi kata sandi baru tidak cocok");
      return;
    }

    setPasswordBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: passwordBaru });
      if (error) throw error;
      toast.success("Kata sandi akun NIK Anda berhasil diperbarui!");
      setPasswordBaru("");
      setKonfirmasiPassword("");
    } catch (err: unknown) {
      toast.error("Gagal mengubah kata sandi", { description: (err as Error)?.message });
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <Card className="p-6 rounded-3xl text-center border shadow-sm relative overflow-hidden bg-gradient-to-b from-primary/5 via-background to-background">
        <div className="relative size-24 mx-auto mb-3">
          {form.avatar_url ? (
            <img
              src={form.avatar_url}
              alt={form.nama}
              className="size-24 rounded-full object-cover border-4 border-background shadow-md"
            />
          ) : (
            <div className="size-24 rounded-full bg-primary/10 text-primary mx-auto flex items-center justify-center text-3xl font-extrabold border-4 border-background shadow-md">
              {(form.nama || "W").charAt(0).toUpperCase()}
            </div>
          )}
        </div>

        <h2 className="text-xl font-bold tracking-tight">{form.nama || "Warga RT 008/001"}</h2>
        <div className="mt-1.5 flex items-center justify-center">
          <Badge variant="outline" className="text-xs px-3 py-0.5 rounded-full">
            Warga RT 008/001
          </Badge>
        </div>
      </Card>

      <Card className="p-6 rounded-3xl border shadow-sm space-y-5">
        <div className="border-b pb-4">
          <h3 className="text-base font-bold tracking-tight">Biodata Akun Warga</h3>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="nama">Nama Lengkap (Sesuai KTP)</Label>
              <Input
                id="nama"
                required
                value={form.nama}
                onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Nomor Induk Kependudukan (NIK)</Label>
              <Input
                disabled
                value={profile?.nik || "—"}
                className="h-11 rounded-xl bg-secondary/50 font-mono text-xs"
              />
              <span className="text-[10px] text-muted-foreground">
                * NIK terdaftar di RT 008/001
              </span>
            </div>

            <div className="space-y-1.5">
              <Label>Nomor Kartu Keluarga (KK)</Label>
              <Input
                disabled
                value={noKK}
                className="h-11 rounded-xl bg-secondary/50 font-mono text-xs"
              />
              <span className="text-[10px] text-muted-foreground">
                * Terdaftar di KK RT 008/001
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="no_hp">Nomor Telepon / WhatsApp</Label>
              <Input
                id="no_hp"
                value={form.no_hp}
                onChange={(e) =>
                  setForm((f) => ({ ...f, no_hp: e.target.value.replace(/\D/g, "").slice(0, 13) }))
                }
                maxLength={13}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="blok_rumah">Nomor Rumah</Label>
              <Input
                id="blok_rumah"
                value={form.blok_rumah}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    blok_rumah: e.target.value.replace(/\D/g, "").slice(0, 5),
                  }))
                }
                maxLength={5}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tanggal_lahir">Tanggal Lahir</Label>
              <DatePickerDDMMYYYY
                value={form.tanggal_lahir}
                onChange={(v) => setForm((f) => ({ ...f, tanggal_lahir: v }))}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Jenis Kelamin</Label>
              <Select
                value={form.jenis_kelamin}
                onValueChange={(v) => setForm((f) => ({ ...f, jenis_kelamin: v }))}
              >
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Laki-laki">Laki-laki</SelectItem>
                  <SelectItem value="Perempuan">Perempuan</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pekerjaan">Pekerjaan</Label>
              <Input
                id="pekerjaan"
                value={form.pekerjaan}
                onChange={(e) => setForm((f) => ({ ...f, pekerjaan: e.target.value }))}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="emergency_contact">Kontak Darurat</Label>
              <Input
                id="emergency_contact"
                value={form.emergency_contact}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    emergency_contact: e.target.value.replace(/\D/g, "").slice(0, 13),
                  }))
                }
                maxLength={13}
                className="h-11 rounded-xl"
              />
            </div>
          </div>

          <div className="pt-3">
            <Button type="submit" disabled={busy} className="w-full h-11 rounded-xl font-medium">
              {busy ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-2" />
                  Menyimpan Profil…
                </>
              ) : (
                "Simpan Perubahan Profil"
              )}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-6 rounded-3xl border shadow-sm space-y-5">
        <div className="border-b pb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold tracking-tight">Ubah Kata Sandi Akun NIK</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Ganti kata sandi awal default Anda dengan kata sandi pribadi yang aman.
            </p>
          </div>
          <KeyRound className="size-5 text-muted-foreground shrink-0" />
        </div>

        <form onSubmit={handleUpdatePassword} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="password_baru">Kata Sandi Baru</Label>
              <Input
                id="password_baru"
                type="password"
                required
                minLength={6}
                placeholder="Minimal 6 karakter"
                value={passwordBaru}
                onChange={(e) => setPasswordBaru(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="konfirmasi_password">Konfirmasi Kata Sandi Baru</Label>
              <Input
                id="konfirmasi_password"
                type="password"
                required
                minLength={6}
                placeholder="Ulangi kata sandi baru"
                value={konfirmasiPassword}
                onChange={(e) => setKonfirmasiPassword(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              disabled={passwordBusy || !passwordBaru || !konfirmasiPassword}
              variant="outline"
              className="w-full h-11 rounded-xl font-medium border-primary/30 text-primary hover:bg-primary/5"
            >
              {passwordBusy ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-2" />
                  Memproses Kata Sandi…
                </>
              ) : (
                "Ubah Kata Sandi Akun"
              )}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function PengaduanTab({ complaints }: { complaints: Complaint[] }) {
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<Complaint | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");

  const filteredComplaints = useMemo(() => {
    if (statusFilter === "all") return complaints;
    return complaints.filter((c) => c.status === statusFilter);
  }, [complaints, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Pengaduan</h2>
        </div>
        <div className="flex items-center gap-2">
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
          <Button size="sm" className="rounded-xl" onClick={() => setOpen(true)}>
            <Plus className="size-3.5 mr-1" /> Ajukan
          </Button>
        </div>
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
              {filteredComplaints.map((c, i) => (
                <tr
                  key={c.id}
                  className="hover:bg-secondary/20 transition cursor-pointer"
                  onClick={() => setThread(c)}
                >
                  <td className="py-3 px-4 text-center text-xs font-mono text-muted-foreground align-middle whitespace-nowrap">
                    {i + 1}
                  </td>
                  <td className="py-3 px-4 text-left font-semibold text-foreground text-xs align-middle">
                    <p className="line-clamp-1 break-words">{profile?.nama ?? "Warga"}</p>
                  </td>
                  <td className="py-3 px-4 text-left text-xs align-middle">
                    <p className="font-semibold text-foreground leading-tight text-xs break-words [overflow-wrap:anywhere]">
                      {c.judul}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-center text-xs text-muted-foreground whitespace-nowrap align-middle">
                    {c.created_at ? formatDDMMYYYY(c.created_at.split("T")[0]) : "-"}
                  </td>
                  <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                    <StatusBadge s={c.status} />
                  </td>
                </tr>
              ))}
              {filteredComplaints.length === 0 && (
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

      <BuatPengaduanDialog open={open} onOpenChange={setOpen} />
      {thread && (
        <PengaduanThreadDialog
          complaint={thread}
          open={!!thread}
          onOpenChange={(v) => !v && setThread(null)}
        />
      )}
    </div>
  );
}

function PengaduanThreadDialog({
  complaint,
  open,
  onOpenChange,
}: {
  complaint: Complaint;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { user } = useAuth();
  const { replies, text, setText, busy, send, reload } = useComplaintThread(complaint.id, {
    open,
    notifyTargets: "staff",
    complaintTitle: complaint.judul,
  });

  useEffect(() => {
    if (!open) return;
    const ch = supabase
      .channel(`warga-complaint-${complaint.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "complaint_replies",
          filter: `complaint_id=eq.${complaint.id}`,
        },
        () => void reload(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, complaint.id]);

  const canChat = complaint.status === "processing";
  let disabledMessage = "";
  if (complaint.status === "pending") {
    disabledMessage =
      "Pengaduan masih menunggu respon ketua RT 008/001. Pengaduan dapat digunakan setelah diproses.";
  } else if (complaint.status === "rejected") {
    disabledMessage = "Pengaduan ini ditolak oleh ketua RT 008/001.";
  } else if (complaint.status === "completed") {
    disabledMessage = "Pengaduan ini telah selesai ditangani ketua RT 008/001.";
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-lg">
        <DialogHeader>
          <DialogTitle>Percakapan Pengaduan</DialogTitle>
        </DialogHeader>
        <div className="max-h-72 overflow-y-auto space-y-2 py-2">
          {replies.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-6">
              Belum ada balasan dari pengurus.
            </p>
          )}
          {replies.map((r) => {
            const mine = r.user_id === user?.id;
            return (
              <div key={r.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
                >
                  <p className="text-[10px] font-bold opacity-80 mb-0.5">
                    {mine ? "Saya" : r.nama}
                  </p>
                  <p className="leading-snug whitespace-pre-line">{r.isi}</p>
                  <p className="text-[10px] opacity-70 mt-1">{waktuRelatif(r.created_at)}</p>
                </div>
              </div>
            );
          })}
        </div>
        {canChat ? (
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
        ) : (
          <div className="rounded-xl bg-muted/50 border p-3 text-center text-xs text-muted-foreground font-medium">
            {disabledMessage || "Fitur chat tidak tersedia untuk status pengaduan saat ini."}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function BuatPengaduanDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { user } = useAuth();
  const [judul, setJudul] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!user) return;
    if (!judul.trim()) {
      toast.error("Judul pengaduan wajib diisi");
      return;
    }
    if (!deskripsi.trim()) {
      toast.error("Deskripsi pengaduan wajib diisi");
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("complaints")
      .insert({ user_id: user.id, judul, kategori: "umum", deskripsi });
    setBusy(false);
    if (error) {
      toast.error("Gagal mengirim", { description: (error as Error).message });
      return;
    }
    toast.success("Pengaduan terkirim ke pengurus.");
    setJudul("");
    setDeskripsi("");
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Pengaduan Baru</DialogTitle>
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
            <Label>Deskripsi</Label>
            <Textarea
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              className="mt-1.5 rounded-xl"
              rows={4}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            disabled={busy || !judul.trim() || !deskripsi.trim()}
            onClick={submit}
            className="rounded-xl"
          >
            {busy ? "Mengirim..." : "Kirim"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
