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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { RequireRole } from "@/components/require-role";
import { AppShell, type NavItem } from "@/components/app-shell";
import { rupiah, tanggalSingkat, waktuRelatif } from "@/lib/format";
import { billStatus as computeBillStatus, myBills as filterMyBills } from "@/lib/bills";
import { useComplaintThread } from "@/hooks/use-complaint-thread";
import {
  Home,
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
  Send,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { EmptyState } from "@/components/empty-state";
import { PageSkeleton } from "@/components/loading-skeletons";

export const Route = createFileRoute("/warga")({
  head: () => ({
    meta: [
      { title: "Aplikasi Warga — WargaConnect" },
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
        <p className="text-sm text-muted-foreground mt-1">{error.message}</p>
        <Button className="mt-4 rounded-xl" onClick={reset}>
          Coba Lagi
        </Button>
      </div>
    </div>
  ),
});

const tabs = [
  { key: "home", icon: Home, label: "Beranda" },
  { key: "tagihan", icon: Receipt, label: "Tagihan" },
  { key: "info", icon: Megaphone, label: "Info" },
  { key: "notif", icon: Bell, label: "Notif" },
  { key: "akun", icon: User, label: "Akun" },
] as const;

type TabKey = (typeof tabs)[number]["key"];

type Bill = {
  id: string;
  judul: string;
  deskripsi: string | null;
  nominal: number;
  periode: string | null;
  due_date: string;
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
  created_at: string;
};
type Notification = {
  id: string;
  judul: string;
  isi: string | null;
  tipe: string;
  link: string | null;
  read: boolean;
  created_at: string;
};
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
  if (s === "lunas")
    return (
      <Badge className="bg-success/15 text-success hover:bg-success/15 rounded-md font-bold text-[10px] uppercase tracking-wider">
        <CheckCircle2 className="size-3 mr-1" />
        Lunas
      </Badge>
    );
  if (s === "pending")
    return (
      <Badge className="bg-warning/15 text-warning-foreground hover:bg-warning/15 rounded-md font-bold text-[10px] uppercase tracking-wider">
        <Clock className="size-3 mr-1" />
        Menunggu
      </Badge>
    );
  if (s === "ditolak")
    return (
      <Badge className="bg-destructive/10 text-destructive hover:bg-destructive/10 rounded-md font-bold text-[10px] uppercase tracking-wider">
        <AlertCircle className="size-3 mr-1" />
        Ditolak
      </Badge>
    );
  if (s === "processing")
    return (
      <Badge className="bg-info/15 text-info hover:bg-info/15 rounded-md font-bold text-[10px] uppercase tracking-wider">
        <Clock className="size-3 mr-1" />
        PROSES
      </Badge>
    );
  if (s === "completed")
    return (
      <Badge className="bg-success/15 text-success hover:bg-success/15 rounded-md font-bold text-[10px] uppercase tracking-wider">
        <CheckCircle2 className="size-3 mr-1" />
        SELESAI
      </Badge>
    );
  if (s === "rejected")
    return (
      <Badge className="bg-destructive/10 text-destructive hover:bg-destructive/10 rounded-md font-bold text-[10px] uppercase tracking-wider">
        <AlertCircle className="size-3 mr-1" />
        TOLAK
      </Badge>
    );
  return (
    <Badge className="bg-secondary text-foreground/70 hover:bg-secondary rounded-md font-bold text-[10px] uppercase tracking-wider">
      Belum Bayar
    </Badge>
  );
}

function KategoriBadge({ k }: { k: string }) {
  const map: Record<string, string> = {
    umum: "bg-secondary text-foreground/70",
    kegiatan: "bg-info/15 text-info",
    darurat: "bg-destructive/10 text-destructive",
    maintenance: "bg-warning/15 text-warning-foreground",
    keuangan: "bg-success/15 text-success",
  };
  return (
    <Badge
      className={`${map[k] ?? map.umum} rounded-md text-[10px] uppercase tracking-wider hover:${map[k]}`}
    >
      {k}
    </Badge>
  );
}

function WargaApp() {
  const { user, profile } = useAuth();
  const [tab, setTab] = useState<TabKey>("home");
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);

  const userId = user?.id;
  const reload = useCallback(async () => {
    if (!userId) return;
    const [b, p, a, n, t, c] = await Promise.all([
      supabase.from("bills").select("*").order("due_date", { ascending: true }),
      supabase.from("payments").select("*").eq("user_id", userId),
      supabase
        .from("announcements")
        .select("*")
        .order("pinned", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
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
    ]);
    setBills((b.data ?? []) as unknown as Bill[]);
    setPayments((p.data ?? []) as Payment[]);
    setAnnouncements((a.data ?? []) as Announcement[]);
    setNotifications((n.data ?? []) as Notification[]);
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
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => void reload(),
      )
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
  const unread = notifications.filter((n) => !n.read).length;

  const markRead = async (id: string) => {
    await supabase.from("notifications").update({ read: true }).eq("id", id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const nav: NavItem[] = [
    { key: "home", label: "Beranda", icon: Home },
    { key: "tagihan", label: "Tagihan", icon: Receipt },
    { key: "info", label: "Pengumuman", icon: Megaphone },
    { key: "notif", label: "Notifikasi", icon: Bell, badge: unread },
    { key: "akun", label: "Akun & Keluhan", icon: User },
  ];

  if (loading) {
    return (
      <AppShell
        role="warga"
        roleLabel="Warga"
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
      roleLabel="Warga"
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
          onPay={() => setTab("tagihan")}
        />
      )}
      {tab === "tagihan" && (
        <TagihanTab
          bills={myBills}
          payments={payments}
          billStatus={billStatus}
          userId={userId!}
          onChanged={reload}
        />
      )}
      {tab === "info" && <InfoTab list={announcements} />}
      {tab === "notif" && <NotifTab list={notifications} onRead={markRead} />}
      {tab === "akun" && (
        <AkunTab
          nama={profile?.nama ?? ""}
          blok={profile?.blok_rumah ?? ""}
          email={user?.email ?? ""}
          complaints={complaints}
        />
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
  const [selectedMonth, setSelectedMonth] = useState<string>("all");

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
            <Wallet className="size-3.5" /> Saldo Kas RT
          </div>
          <p className="text-lg font-bold mt-1">{rupiah(kasTotal)}</p>
        </Card>
        <Card className="p-4 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Sparkles className="size-3.5" /> Pengumuman
          </div>
          <p className="text-lg font-bold mt-1">{announcements.length} aktif</p>
        </Card>
      </div>

      <Card className="p-5 rounded-3xl">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div>
            <h3 className="font-bold tracking-tight">Pemasukan Kas Bulanan</h3>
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
          <h3 className="font-bold tracking-tight">Pengumuman Terbaru</h3>
        </div>
        <div className="space-y-2.5">
          {announcements.slice(0, 3).map((a) => (
            <Card key={a.id} className="p-4 rounded-2xl flex items-start gap-3">
              <div className="size-10 rounded-xl bg-accent text-primary flex items-center justify-center shrink-0">
                <Megaphone className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <KategoriBadge k={a.kategori} />
                  <span className="text-[10px] text-muted-foreground">
                    {waktuRelatif(a.created_at)}
                  </span>
                </div>
                <p className="text-sm font-semibold mt-1 leading-tight">{a.judul}</p>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{a.isi}</p>
              </div>
            </Card>
          ))}
          {announcements.length === 0 && (
            <EmptyState
              icon={Megaphone}
              title="Belum ada pengumuman"
              description="Pengumuman dari pengurus akan muncul di sini."
            />
          )}
        </div>
      </div>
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
        <h2 className="text-xl font-bold tracking-tight">Tagihan Saya</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Bayar manual transfer lalu unggah bukti.
        </p>
      </div>
      {bills.map((b) => {
        const status = billStatus(b.id);
        const lastPayment = payments.find((p) => p.bill_id === b.id);
        return (
          <Card key={b.id} className="p-5 rounded-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{b.judul}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{b.periode ?? "—"}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Jatuh tempo: {tanggalSingkat(b.due_date)}
                </p>
              </div>
              <StatusBadge s={status} />
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <p className="text-xl font-extrabold tracking-tight">{rupiah(Number(b.nominal))}</p>
              {status !== "lunas" && (
                <UploadBuktiDialog
                  bill={b}
                  userId={userId}
                  existing={lastPayment}
                  onDone={onChanged}
                />
              )}
            </div>
            {lastPayment?.bukti_url && (
              <p className="text-[10px] text-muted-foreground mt-2 truncate">Bukti tersimpan</p>
            )}
          </Card>
        );
      })}
      {bills.length === 0 && (
        <EmptyState
          icon={Receipt}
          title="Tidak ada tagihan aktif"
          description="Tagihan baru akan muncul di sini."
        />
      )}
    </div>
  );
}

function UploadBuktiDialog({
  bill,
  userId,
  existing,
  onDone,
}: {
  bill: Bill;
  userId: string;
  existing?: Payment;
  onDone: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [catatan, setCatatan] = useState("");
  const [nominal, setNominal] = useState<string>(String(bill.nominal));
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = async () => {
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
            nominal: Number(nominal),
            bukti_url,
            catatan,
            status: "pending",
          })
          .eq("id", existing.id)
          .select("id");
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error(
            "Tidak ada pembayaran yang diperbarui. Kirim ulang hanya untuk pembayaran milik Anda yang belum lunas.",
          );
        }
      } else {
        const { error } = await supabase.from("payments").insert({
          bill_id: bill.id,
          user_id: userId,
          nominal: Number(nominal),
          bukti_url,
          catatan,
          status: "pending",
        });
        if (error) throw error;
      }
      toast.success("Bukti dikirim", { description: "Menunggu verifikasi pengurus." });
      setOpen(false);
      await onDone();
    } catch (e) {
      toast.error("Gagal mengirim", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="rounded-xl">
          <Upload className="size-3.5 mr-1" />
          {existing ? "Kirim Ulang" : "Bayar"}
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Unggah Bukti Pembayaran</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="rounded-xl bg-secondary p-3 text-sm">
            <p className="font-semibold">{bill.judul}</p>
            <p className="text-muted-foreground text-xs mt-0.5">
              Transfer ke <b>BCA 1234567890</b> a/n Kas RT 05
            </p>
          </div>
          <div>
            <Label>Nominal Transfer</Label>
            <Input
              type="number"
              value={nominal}
              onChange={(e) => setNominal(e.target.value)}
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

function InfoTab({ list }: { list: Announcement[] }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Pengumuman</h2>
        <p className="text-xs text-muted-foreground mt-0.5">Informasi terbaru dari pengurus RT.</p>
      </div>
      {list.map((a) => (
        <Card key={a.id} className="p-5 rounded-2xl">
          <div className="flex items-center gap-2">
            <KategoriBadge k={a.kategori} />
            <span className="text-[10px] text-muted-foreground">{waktuRelatif(a.created_at)}</span>
            {a.pinned && (
              <Badge variant="secondary" className="rounded-md text-[10px]">
                Disematkan
              </Badge>
            )}
          </div>
          <h3 className="font-semibold mt-2 leading-tight">{a.judul}</h3>
          <p className="text-sm text-muted-foreground mt-1.5 whitespace-pre-line">{a.isi}</p>
        </Card>
      ))}
      {list.length === 0 && (
        <EmptyState
          icon={Megaphone}
          title="Belum ada pengumuman"
          description="Pengumuman dari pengurus RT akan muncul di sini."
        />
      )}
    </div>
  );
}

function NotifTab({ list, onRead }: { list: Notification[]; onRead: (id: string) => void }) {
  const unread = list.filter((n) => !n.read).length;
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Notifikasi</h2>
        <p className="text-xs text-muted-foreground mt-0.5">{unread} notifikasi belum dibaca.</p>
      </div>
      {list.map((n) => (
        <Card
          key={n.id}
          onClick={() => !n.read && onRead(n.id)}
          className={`p-4 rounded-2xl flex gap-3 cursor-pointer ${!n.read ? "bg-accent/40 border-primary/20" : ""}`}
        >
          <div
            className={`size-10 rounded-xl flex items-center justify-center shrink-0 ${n.tipe === "alert" ? "bg-warning/15 text-warning-foreground" : n.tipe === "payment" ? "bg-success/15 text-success" : "bg-info/15 text-info"}`}
          >
            {n.tipe === "alert" ? (
              <AlertCircle className="size-4" />
            ) : n.tipe === "payment" ? (
              <CheckCircle2 className="size-4" />
            ) : (
              <Bell className="size-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-tight">{n.judul}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{n.isi}</p>
            <p className="text-[10px] text-muted-foreground mt-1.5">{waktuRelatif(n.created_at)}</p>
          </div>
          {!n.read && <div className="size-2 rounded-full bg-primary mt-1.5 shrink-0" />}
        </Card>
      ))}
      {list.length === 0 && (
        <EmptyState
          icon={Bell}
          title="Belum ada notifikasi"
          description="Notifikasi baru akan muncul di sini."
        />
      )}
    </div>
  );
}

function AkunTab({
  nama,
  blok,
  email,
  complaints,
}: {
  nama: string;
  blok: string;
  email: string;
  complaints: Complaint[];
}) {
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<Complaint | null>(null);
  return (
    <div className="space-y-4">
      <Card className="p-6 rounded-3xl text-center">
        <div className="size-20 rounded-full bg-accent text-accent-foreground mx-auto flex items-center justify-center text-2xl font-bold">
          {nama.charAt(0)}
        </div>
        <h2 className="text-lg font-bold mt-3">{nama}</h2>
        <p className="text-xs text-muted-foreground">
          {blok || "—"} • {email}
        </p>
        <Badge variant="secondary" className="rounded-full mt-3">
          Warga Aktif
        </Badge>
      </Card>

      <Card className="rounded-2xl divide-y">
        <button
          onClick={() => setOpen(true)}
          className="w-full flex items-center justify-between p-4 hover:bg-secondary/50 transition first:rounded-t-2xl"
        >
          <span className="text-sm font-medium">Buat Keluhan Baru</span>
          <Plus className="size-4 text-muted-foreground" />
        </button>
      </Card>

      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-sm font-bold tracking-tight">Keluhan Saya</h3>
          <span className="text-[10px] text-muted-foreground">{complaints.length} total</span>
        </div>
        <div className="space-y-2">
          {complaints.length === 0 && (
            <EmptyState
              icon={MessageSquare}
              title="Belum ada keluhan"
              description="Keluhan yang Anda laporkan akan muncul di sini."
            />
          )}
          {complaints.map((c) => (
            <Card
              key={c.id}
              onClick={() => setThread(c)}
              className="p-4 rounded-2xl flex items-start gap-3 cursor-pointer hover:bg-secondary/40 transition"
            >
              <div className="size-10 rounded-xl bg-accent text-primary flex items-center justify-center shrink-0">
                <MessageSquare className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Badge
                    variant="secondary"
                    className="rounded-md text-[10px] uppercase tracking-wider"
                  >
                    {c.kategori}
                  </Badge>
                  <StatusBadge s={c.status} />
                  <span className="text-[10px] text-muted-foreground">
                    {waktuRelatif(c.created_at)}
                  </span>
                </div>
                <p className="text-sm font-semibold mt-1 leading-tight">{c.judul}</p>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{c.deskripsi}</p>
              </div>
              <ChevronRight className="size-4 text-muted-foreground mt-1.5 shrink-0" />
            </Card>
          ))}
        </div>
      </div>

      <BuatKeluhanDialog open={open} onOpenChange={setOpen} />
      {thread && (
        <KeluhanThreadDialog
          complaint={thread}
          open={!!thread}
          onOpenChange={(v) => !v && setThread(null)}
        />
      )}
    </div>
  );
}

function KeluhanThreadDialog({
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-lg">
        <DialogHeader>
          <DialogTitle>Percakapan Keluhan</DialogTitle>
        </DialogHeader>
        <div className="rounded-xl bg-secondary/50 p-3 text-sm">
          <b>{complaint.judul}</b>
          <p className="text-xs text-muted-foreground mt-0.5 whitespace-pre-line">
            {complaint.deskripsi}
          </p>
        </div>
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

function BuatKeluhanDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { user } = useAuth();
  const [judul, setJudul] = useState("");
  const [kategori, setKategori] = useState("umum");
  const [deskripsi, setDeskripsi] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!user) return;
    if (!judul.trim()) {
      toast.error("Judul keluhan wajib diisi");
      return;
    }
    if (!deskripsi.trim()) {
      toast.error("Deskripsi keluhan wajib diisi");
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("complaints")
      .insert({ user_id: user.id, judul, kategori, deskripsi });
    setBusy(false);
    if (error) {
      toast.error("Gagal mengirim", { description: error.message });
      return;
    }
    toast.success("Keluhan terkirim ke pengurus.");
    setJudul("");
    setDeskripsi("");
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Keluhan Baru</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Judul</Label>
            <Input
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              className="mt-1.5 rounded-xl"
              placeholder="Contoh: Lampu jalan mati"
            />
          </div>
          <div>
            <Label>Kategori</Label>
            <Input
              value={kategori}
              onChange={(e) => setKategori(e.target.value)}
              className="mt-1.5 rounded-xl"
              placeholder="fasilitas / kebersihan / keamanan"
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
