import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  DialogTrigger,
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
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { RequireRole } from "@/components/require-role";
import { rupiah, waktuRelatif, exportCsv, tanggalSingkat, formatDDMMYYYY } from "@/lib/format";
import { calculateTotalUnpaid, calculateTotalPaid } from "@/lib/bills";
import { printSuratPengantar } from "@/lib/printSurat";
import {
  LayoutDashboard,
  Megaphone,
  Users,
  ArrowDownLeft,
  ArrowUpRight,
  FileBarChart,
  ClipboardList,
  MessageSquareWarning,
  Settings,
  Plus,
  Trash2,
  KeyRound,
  UserCog,
  Search,
  AlertTriangle,
  Download,
  CheckCircle2,
  X,
  Eye,
  Edit,
  Printer,
  Pencil,
  Image as ImageIcon,
  Receipt,
  Wallet,
  ShieldCheck,
  Save,
  FileText,
  Calendar as CalendarIcon,
  Calendar,
  Activity,
  ArrowDownRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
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
import { toast } from "sonner";
import { StatCardsSkeleton, TableSkeleton } from "@/components/loading-skeletons";
import { EmptyState } from "@/components/empty-state";
import { AppShell, type NavItem } from "@/components/app-shell";
import { ExpenseDetailDialog, type ExpenseRequest } from "@/components/expense-approvals";
import { BillInfoDetail } from "@/routes/bendahara";
import {
  adminListUsers,
  adminCreateStaff,
  adminSetUserRole,
  adminDeleteUser,
  adminResetPassword,
  getRtWargaList,
  getRtStaffNames,
} from "@/lib/admin-users.functions";
import {
  adminListKK,
  adminAddKK,
  adminUpdateKK,
  adminDeleteKK,
  type KartuKeluargaItem,
} from "@/lib/warga-kk.functions";

export const Route = createFileRoute("/superadmin")({
  head: () => ({
    meta: [{ title: "Admin RT 008/001 — WargaConnect" }, { name: "robots", content: "noindex" }],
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
        <h2 className="text-lg font-semibold">Gagal memuat Admin Panel</h2>
        <p className="text-sm text-muted-foreground mt-1">{(error as Error).message}</p>
        <Button className="mt-4 rounded-xl" onClick={reset}>
          Coba Lagi
        </Button>
      </div>
    </div>
  ),
});

type Section =
  | "beranda"
  | "pengumuman"
  | "warga"
  | "pemasukan"
  | "pengeluaran"
  | "laporan"
  | "layanan"
  | "pengaduan"
  | "pengaturan";

function SuperAdminPanel() {
  const [section, setSection] = useState<Section>("beranda");
  const [pendingKeluhan, setPendingKeluhan] = useState(0);

  useEffect(() => {
    const load = async () => {
      const { count } = await supabase
        .from("complaints")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      setPendingKeluhan(count ?? 0);
    };
    void load();
  }, []);

  const nav: NavItem[] = [
    { key: "beranda", label: "Beranda", icon: LayoutDashboard },
    { key: "pengumuman", label: "Pengumuman", icon: Megaphone },
    { key: "warga", label: "Data Warga", icon: Users },
    { key: "pemasukan", label: "Pemasukan", icon: ArrowDownLeft },
    { key: "pengeluaran", label: "Pengeluaran", icon: ArrowUpRight },
    { key: "laporan", label: "Laporan Keuangan", icon: FileBarChart },
    { key: "layanan", label: "Layanan", icon: ClipboardList },
    { key: "pengaduan", label: "Pengaduan", icon: MessageSquareWarning, badge: pendingKeluhan },
    { key: "pengaturan", label: "Pengaturan RT", icon: Settings },
  ];

  return (
    <AppShell
      role="superadmin"
      roleLabel="Admin RT 008/001"
      accentColor="bg-foreground"
      nav={nav}
      activeKey={section}
      onNavChange={(k) => setSection(k as Section)}
    >
      {section === "beranda" && <SuperAdminBerandaSection />}
      {section === "pengumuman" && <SuperAdminPengumumanSection />}
      {section === "warga" && <SuperAdminWargaSection />}
      {section === "pemasukan" && <SuperAdminPemasukanSection />}
      {section === "pengeluaran" && <SuperAdminPengeluaranSection />}
      {section === "laporan" && <SuperAdminLaporanSection />}
      {section === "layanan" && <SuperAdminLayananSection />}
      {section === "pengaduan" && <SuperAdminPengaduanSection />}
      {section === "pengaturan" && <SuperAdminPengaturanSection />}
    </AppShell>
  );
}

/* ─────────────────────────────────────────────────────────────
   1. TAB BERANDA
───────────────────────────────────────────────────────────── */
function SuperAdminBerandaSection() {
  const [stats, setStats] = useState({
    users: 0,
    masuk: 0,
    keluar: 0,
    anns: 0,
    complaints: 0,
    services: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [
        { count: u },
        { data: finTxs },
        { data: pays },
        { count: a },
        { count: cp },
        { count: s },
      ] = await Promise.all([
        supabase.from("profiles").select("*", { count: "exact", head: true }),
        supabase.from("finance_transactions").select("tipe,nominal"),
        supabase.from("payments").select("nominal,status"),
        supabase.from("announcements").select("*", { count: "exact", head: true }),
        supabase.from("complaints").select("*", { count: "exact", head: true }),
        supabase.from("data_warga" as never).select("*", { count: "exact", head: true }),
      ]);

      let masuk = 0;
      let keluar = 0;

      (finTxs ?? []).forEach((t) => {
        const item = t as Record<string, unknown>;
        if (item.tipe === "masuk") masuk += Number(item.nominal ?? 0);
        else if (item.tipe === "keluar") keluar += Number(item.nominal ?? 0);
      });

      (pays ?? []).forEach((p) => {
        const item = p as Record<string, unknown>;
        if (item.status === "lunas" || item.status === "approved") {
          masuk += Number(item.nominal ?? 0);
        }
      });

      setStats({
        users: u ?? 0,
        masuk,
        keluar,
        anns: a ?? 0,
        complaints: cp ?? 0,
        services: s ?? 0,
      });
      setLoading(false);
    })();
  }, []);

  if (loading) return <StatCardsSkeleton count={7} />;

  const saldo = stats.masuk - stats.keluar;

  const otherCards = [
    { l: "TOTAL PENGUMUMAN", v: stats.anns, i: Megaphone, c: "text-purple-500" },
    { l: "TOTAL USER", v: stats.users, i: Users, c: "text-blue-500" },
    { l: "TOTAL PEMASUKAN", v: rupiah(stats.masuk), i: ArrowUpRight, c: "text-emerald-500" },
    { l: "TOTAL PENGELUARAN", v: rupiah(stats.keluar), i: ArrowDownRight, c: "text-rose-500" },
    { l: "TOTAL LAYANAN", v: stats.services, i: ClipboardList, c: "text-cyan-500" },
    { l: "TOTAL PENGADUAN", v: stats.complaints, i: MessageSquareWarning, c: "text-indigo-500" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Beranda Admin RT 008/001</h2>
      </div>

      {/* 1 Kartu Lebar Menjang Kanan-Kiri di Atas: TOTAL SALDO KAS RT 008/001 */}
      <Card className="w-full p-6 rounded-2xl border bg-card text-center space-y-2 shadow-sm">
        <div className="flex items-center justify-center gap-2">
          <Wallet className="size-5 text-amber-500" />
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            TOTAL SALDO KAS RT 008/001
          </p>
        </div>
        <p className="text-3xl sm:text-4xl font-black text-foreground tracking-tight">
          {rupiah(saldo)}
        </p>
      </Card>

      {/* Grid 6 Kartu: 2 Kanan-Kiri per Baris (2 kebawah, 2 kebawah lagi, 2 kebawah lagi) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {otherCards.map((c) => (
          <Card key={c.l} className="p-5 rounded-2xl border bg-card hover:shadow-sm transition">
            <div className="flex items-center justify-between gap-1">
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold truncate">
                {c.l}
              </p>
              <c.i className={`size-4 shrink-0 ${c.c}`} />
            </div>
            <p className="text-2xl font-extrabold mt-2 tracking-tight truncate">{c.v}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   2. TAB PENGUMUMAN
   Header: id_pengumuman | Judul | Keterangan | Foto | Tanggal | Aksi
───────────────────────────────────────────────────────────── */
type AnnouncementRow = {
  id: string;
  judul: string;
  isi: string;
  kategori: string;
  pinned?: boolean;
  created_at: string;
  attachment_url: string | null;
  tanggal_kegiatan: string | null;
};

function DateInputDdMmYyyy({
  value,
  onChange,
  min,
}: {
  value: string;
  onChange: (v: string) => void;
  min?: string;
}) {
  const nativeRef = useRef<HTMLInputElement>(null);

  const displayValue = useMemo(() => {
    if (!value) return "";
    const parts = value.split("-");
    if (parts.length === 3) {
      const [y, m, d] = parts;
      return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
    }
    return value;
  }, [value]);

  const openPicker = () => {
    try {
      const el = nativeRef.current as unknown;
      if (el) {
        if (typeof el.showPicker === "function") {
          el.showPicker();
        } else if (typeof el.focus === "function") {
          el.focus();
        }
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative mt-1">
      <Input
        type="text"
        placeholder="dd/mm/yyyy"
        value={displayValue}
        readOnly
        onClick={openPicker}
        className="rounded-xl pr-10 cursor-pointer bg-background"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={openPicker}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1"
      >
        <CalendarIcon className="size-4" />
      </button>
      <input
        ref={nativeRef}
        type="date"
        min={min}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sr-only absolute inset-0 opacity-0 pointer-events-none"
      />
    </div>
  );
}

function SuperAdminPengumumanSection() {
  const { user } = useAuth();
  const [list, setList] = useState<AnnouncementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [editFor, setEditFor] = useState<AnnouncementRow | null>(null);
  const [deleteFor, setDeleteFor] = useState<AnnouncementRow | null>(null);
  const [viewFotoUrl, setViewFotoUrl] = useState<string | null>(null);

  const [judul, setJudul] = useState("");
  const [isi, setIsi] = useState("");
  const [tanggalKegiatan, setTanggalKegiatan] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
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
    setList(formatted as AnnouncementRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const filtered = useMemo(() => {
    return list.filter((a) => {
      const s = q.toLowerCase();
      if (!s) return true;
      return a.judul.toLowerCase().includes(s) || a.isi.toLowerCase().includes(s);
    });
  }, [list, q]);

  const openNew = () => {
    const todayStr = new Date().toISOString().split("T")[0];
    setEditFor(null);
    setJudul("");
    setIsi("");
    setTanggalKegiatan(todayStr);
    setFile(null);
    setOpen(true);
  };

  const openEdit = (a: AnnouncementRow) => {
    setEditFor(a);
    setJudul(a.judul);
    setIsi(a.isi);
    setTanggalKegiatan(a.tanggal_kegiatan ?? "");
    setFile(null);
    setOpen(true);
  };

  const todayStr = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }, []);

  const submit = async () => {
    if (!judul.trim() || !isi.trim()) {
      toast.error("Judul dan keterangan pengumuman wajib diisi");
      return;
    }
    if (tanggalKegiatan && tanggalKegiatan < todayStr) {
      toast.error("Tanggal Pengumuman tidak boleh kurang dari hari ini");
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
      const payload: Record<string, unknown> = {
        judul,
        isi,
        kategori: editFor.kategori || "umum",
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
      toast.success("Pengumuman diperbarui");
    } else {
      const payload: Record<string, unknown> = {
        judul,
        isi,
        kategori: "umum",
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
    setBusy(false);
    void reload();
  };

  const doDelete = async () => {
    if (!deleteFor) return;
    setBusy(true);
    await supabase.from("announcements").delete().eq("id", deleteFor.id);
    toast.success("Pengumuman dihapus");
    setDeleteFor(null);
    setBusy(false);
    void reload();
  };

  const getPublicUrl = (path: string | null) => {
    if (!path) return null;
    if (path.startsWith("http")) return path;
    const { data } = supabase.storage.from("pengumuman").getPublicUrl(path);
    return data.publicUrl;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Kelola Pengumuman</h2>
        </div>
        <Button className="rounded-xl" onClick={openNew}>
          <Plus className="size-4 mr-1" />
          Tambah Pengumuman
        </Button>
      </div>

      <Card className="rounded-2xl overflow-hidden border bg-card">
        <div className="p-6 pb-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 max-w-xs">
              <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Cari pengumuman..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="pl-9 rounded-xl"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-6 pt-0">
            <TableSkeleton rows={5} cols={6} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] table-fixed text-sm border-collapse">
              <thead className="text-left text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3 px-4 w-[5%] text-center font-semibold whitespace-nowrap">
                    Id
                  </th>
                  <th className="py-3 px-4 w-[20%] text-left font-semibold">Judul</th>
                  <th className="py-3 px-4 w-[45%] text-left font-semibold">Keterangan</th>
                  <th className="py-3 px-4 w-[10%] text-center font-semibold whitespace-nowrap">
                    Foto
                  </th>
                  <th className="py-3 px-4 w-[12%] text-center font-semibold whitespace-nowrap">
                    Tanggal
                  </th>
                  <th className="py-3 px-4 w-[8%] text-center font-semibold whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filtered.map((item, idx) => {
                  const fotoUrl = getPublicUrl(item.attachment_url);
                  return (
                    <tr key={item.id} className="hover:bg-secondary/20 transition">
                      <td className="py-3 px-4 text-center text-xs font-mono text-muted-foreground align-middle whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4 font-semibold text-foreground align-middle text-xs">
                        <div className="flex items-center gap-2">
                          <span className="leading-tight line-clamp-2 break-words [overflow-wrap:anywhere]">
                            {item.judul}
                          </span>
                          {item.pinned && (
                            <Badge variant="secondary" className="rounded-md text-[10px] shrink-0">
                              Disematkan
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground text-xs align-middle">
                        <p className="line-clamp-2 leading-relaxed break-words [overflow-wrap:anywhere]">
                          {item.isi}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-center align-middle">
                        {fotoUrl ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="rounded-lg h-8 px-2 text-xs text-primary"
                            onClick={() => setViewFotoUrl(fotoUrl)}
                          >
                            <ImageIcon className="size-3.5 mr-1" /> View
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground italic">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center text-xs text-muted-foreground whitespace-nowrap align-middle">
                        {item.tanggal_kegiatan
                          ? formatDDMMYYYY(item.tanggal_kegiatan)
                          : formatDDMMYYYY(item.created_at.split("T")[0])}
                      </td>
                      <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="rounded-lg h-8 w-8 p-0"
                            onClick={() => openEdit(item)}
                            title="Edit"
                          >
                            <Edit className="size-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="rounded-lg h-8 w-8 p-0 text-destructive"
                            onClick={() => setDeleteFor(item)}
                            title="Hapus"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                      Tidak ada pengumuman.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Dialog Tambah / Edit */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle>{editFor ? "Edit Pengumuman" : "Tambah Pengumuman Baru"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div>
              <Label>Judul Pengumuman</Label>
              <Input
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                className="mt-1 rounded-xl"
              />
            </div>
            <div>
              <Label>Tanggal Pengumuman</Label>
              <DateInputDdMmYyyy
                value={tanggalKegiatan}
                onChange={setTanggalKegiatan}
                min={todayStr}
              />
            </div>
            <div>
              <Label>Keterangan Pengumuman</Label>
              <Textarea
                rows={4}
                value={isi}
                onChange={(e) => setIsi(e.target.value)}
                className="mt-1 rounded-xl"
              />
            </div>
            <div>
              <Label>Lampiran Foto (opsional)</Label>
              <Input
                type="file"
                accept="image/*"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1 rounded-xl text-xs"
              />
            </div>
          </div>
          <DialogFooter className="mt-2">
            <Button variant="outline" className="rounded-xl" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button className="rounded-xl" disabled={busy} onClick={submit}>
              {busy ? "Menyimpan…" : "Simpan Pengumuman"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Foto Preview */}
      <Dialog open={!!viewFotoUrl} onOpenChange={(o) => !o && setViewFotoUrl(null)}>
        <DialogContent className="rounded-2xl max-w-md p-4 text-center">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold mb-2">Foto Pengumuman</DialogTitle>
          </DialogHeader>
          {viewFotoUrl && (
            <img
              src={viewFotoUrl}
              alt="Foto Pengumuman"
              className="w-full h-auto max-h-96 object-contain rounded-xl border"
            />
          )}
          <DialogFooter className="mt-3">
            <Button
              variant="outline"
              className="rounded-xl w-full"
              onClick={() => setViewFotoUrl(null)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Hapus */}
      <AlertDialog open={!!deleteFor} onOpenChange={(o) => !o && setDeleteFor(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Pengumuman?</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus pengumuman &quot;{deleteFor?.judul}&quot;? Tindakan
              ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={doDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? "Menghapus…" : "Ya, Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   3. TAB DATA WARGA
   Isi: Semua atribut warga + status (warga, bendahara, Ketua RT, Admin)
───────────────────────────────────────────────────────────── */
type AppRole = "superadmin" | "admin" | "bendahara" | "warga";
type FullUserRow = {
  id: string;
  nama: string;
  nik: string | null;
  no_kk?: string | null;
  email: string;
  no_hp: string | null;
  blok_rumah: string | null;
  alamat_lengkap: string | null;
  jenis_kelamin: string | null;
  tanggal_lahir: string | null;
  pekerjaan: string | null;
  status_tinggal: string | null;
  emergency_contact: string | null;
  status: string | null;
  roles: AppRole[];
  primary_role: AppRole;
  created_at: string;
};

function SuperAdminWargaSection() {
  const { user: me } = useAuth();
  const listFn = useServerFn(adminListUsers);
  const createFn = useServerFn(adminCreateStaff);
  const setRoleFn = useServerFn(adminSetUserRole);
  const deleteFn = useServerFn(adminDeleteUser);
  const resetFn = useServerFn(adminResetPassword);

  const addKkFn = useServerFn(adminAddKK);
  const updateKkFn = useServerFn(adminUpdateKK);
  const listKkFn = useServerFn(adminListKK);
  const deleteKkFn = useServerFn(adminDeleteKK);

  const [users, setUsers] = useState<FullUserRow[]>([]);
  const [kkList, setKkList] = useState<KartuKeluargaItem[]>([]);
  const [deleteKkId, setDeleteKkId] = useState<string | null>(null);
  const [expandedKk, setExpandedKk] = useState<Record<string, boolean>>({});

  const [kkModalOpen, setKkModalOpen] = useState(false);
  const [editingKK, setEditingKK] = useState<KartuKeluargaItem | null>(null);
  const [kkForm, setKkForm] = useState({ no_kk: "", kepala_keluarga: "" });
  const [kkBusy, setKkBusy] = useState(false);

  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filterRole, setFilterRole] = useState<"all" | AppRole>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [roleFor, setRoleFor] = useState<FullUserRow | null>(null);
  const [detailFor, setDetailFor] = useState<FullUserRow | null>(null);
  const [pwFor, setPwFor] = useState<FullUserRow | null>(null);
  const [deleteFor, setDeleteFor] = useState<FullUserRow | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [uData, kData] = await Promise.all([listFn(), listKkFn()]);
      setUsers(uData as FullUserRow[]);
      setKkList(kData as KartuKeluargaItem[]);
    } catch (e) {
      toast.error("Gagal memuat data warga", { description: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, [listFn, listKkFn]);

  const submitKK = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kkForm.no_kk.length !== 16) {
      toast.error("Nomor KK harus 16 digit angka");
      return;
    }
    setKkBusy(true);
    try {
      if (editingKK) {
        await updateKkFn({
          data: {
            id: editingKK.id,
            no_kk: kkForm.no_kk,
            kepala_keluarga: kkForm.kepala_keluarga,
          },
        });
        toast.success("Data Kartu Keluarga berhasil diperbarui");
      } else {
        await addKkFn({
          data: {
            no_kk: kkForm.no_kk,
            kepala_keluarga: kkForm.kepala_keluarga,
          },
        });
        toast.success("Kartu Keluarga baru berhasil ditambahkan");
      }
      setKkModalOpen(false);
      await reload();
    } catch (err: unknown) {
      toast.error("Gagal menyimpan Kartu Keluarga", { description: (err as Error)?.message });
    } finally {
      setKkBusy(false);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedKk((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const confirmDeleteKK = async () => {
    if (!deleteKkId) return;
    setBusy(true);
    try {
      await deleteKkFn({ data: { id: deleteKkId } });
      toast.success("Kartu Keluarga (KK) berhasil dihapus");
      setDeleteKkId(null);
      await reload();
    } catch (e) {
      toast.error("Gagal menghapus KK", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void reload();
  }, [reload]);

  const { stafList, wargaList } = useMemo(() => {
    const matched = users.filter((u) => {
      if (filterRole !== "all" && u.primary_role !== filterRole) return false;
      const s = q.toLowerCase();
      if (!s) return true;
      return (
        u.nama.toLowerCase().includes(s) ||
        u.email.toLowerCase().includes(s) ||
        (u.nik ?? "").toLowerCase().includes(s) ||
        (u.blok_rumah ?? "").toLowerCase().includes(s)
      );
    });

    const staf = matched.filter(
      (u) =>
        u.primary_role === "superadmin" ||
        u.primary_role === "admin" ||
        u.primary_role === "bendahara",
    );
    const warga = matched.filter((u) => u.primary_role === "warga");

    return { stafList: staf, wargaList: warga };
  }, [users, q, filterRole]);

  const filteredKK = useMemo(() => {
    const s = q.toLowerCase();
    if (!s) return kkList;
    return kkList.filter(
      (k) =>
        k.no_kk.toLowerCase().includes(s) ||
        k.kepala_keluarga.toLowerCase().includes(s) ||
        (k.alamat_blok || "").toLowerCase().includes(s) ||
        k.anggota.some((a) => a.nik.includes(s) || a.nama.toLowerCase().includes(s)),
    );
  }, [kkList, q]);

  const roleLabelMap: Record<AppRole, string> = {
    superadmin: "Admin RT 008/001",
    admin: "Ketua RT 008/001",
    bendahara: "Bendahara RT 008/001",
    warga: "Warga RT 008/001",
  };

  const doCreate = async (d: {
    email: string;
    password: string;
    nama: string;
    role: "admin" | "bendahara";
  }) => {
    setBusy(true);
    try {
      await createFn({ data: { ...d } });
      toast.success("Akun pengurus berhasil dibuat");
      setCreateOpen(false);
      await reload();
    } catch (e) {
      toast.error("Gagal membuat akun", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const doSetRole = async (role: AppRole) => {
    if (!roleFor) return;
    setBusy(true);
    try {
      await setRoleFn({ data: { userId: roleFor.id, role } });
      toast.success("Role warga diperbarui");
      setRoleFor(null);
      await reload();
    } catch (e) {
      toast.error("Gagal memperbarui role", { description: (e as Error).message });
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
      toast.success("Password berhasil direset");
      setPwFor(null);
    } catch (e) {
      toast.error("Gagal reset password", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Kelola Data Warga & Pengurus RT</h2>
        </div>
        <div className="flex items-center gap-2 flex-1 max-w-md justify-end">
          <div className="relative flex-1 max-w-xs">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari nama, NIK, email..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-9 rounded-xl"
            />
          </div>
          <Select value={filterRole} onValueChange={(v) => setFilterRole(v as typeof filterRole)}>
            <SelectTrigger className="w-44 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Status Role</SelectItem>
              <SelectItem value="superadmin">Admin RT 008/001</SelectItem>
              <SelectItem value="admin">Ketua RT 008/001</SelectItem>
              <SelectItem value="bendahara">Bendahara RT 008/001</SelectItem>
              <SelectItem value="warga">Warga RT 008/001</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Tabel 0: Kelola Kartu Keluarga (KK) */}
      <Card className="p-6 rounded-2xl border bg-card">
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <div>
            <h3 className="text-lg font-bold tracking-tight">Data Kartu Keluarga</h3>
          </div>
          <Button
            size="sm"
            className="rounded-xl"
            onClick={() => {
              setEditingKK(null);
              setKkForm({ no_kk: "", kepala_keluarga: "" });
              setKkModalOpen(true);
            }}
          >
            <Plus className="size-4 mr-1.5" /> Tambah KK
          </Button>
        </div>

        {loading ? (
          <TableSkeleton rows={3} cols={5} />
        ) : filteredKK.length === 0 ? (
          <p className="text-center text-xs text-muted-foreground py-8">
            Belum ada Data Kartu Keluarga.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-xs border-collapse">
              <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3 px-3 w-12 text-center font-semibold">ID</th>
                  <th className="py-3 px-3 font-semibold text-left">NOMOR KK</th>
                  <th className="py-3 px-3 font-semibold text-left">KEPALA KELUARGA</th>
                  <th className="py-3 px-3 font-semibold text-center">JUMLAH ANGGOTA</th>
                  <th className="py-3 px-3 font-semibold text-center w-24">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredKK.map((kk, idx) => (
                  <tr key={kk.id} className="hover:bg-secondary/20 transition">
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
                    <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 rounded-lg text-muted-foreground hover:bg-secondary/30"
                          onClick={() => {
                            setEditingKK(kk);
                            setKkForm({ no_kk: kk.no_kk, kepala_keluarga: kk.kepala_keluarga });
                            setKkModalOpen(true);
                          }}
                          title="Edit Kartu Keluarga (KK)"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 rounded-lg text-destructive hover:bg-destructive/10"
                          onClick={() => setDeleteKkId(kk.id)}
                          title="Hapus Kartu Keluarga (KK)"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Tabel 1: Kelola Data Warga */}
      <Card className="p-6 rounded-2xl border bg-card">
        <div className="mb-4">
          <h3 className="text-lg font-bold tracking-tight">Data Warga </h3>
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] table-fixed text-sm border-collapse">
              <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3.5 px-3 w-[5%] text-center font-semibold whitespace-nowrap">
                    Id
                  </th>
                  <th className="py-3.5 px-3 w-[30%] text-left font-semibold">Nama Warga</th>
                  <th className="py-3.5 px-3 w-[30%] text-left font-semibold">NIK</th>
                  <th className="py-3.5 px-3 w-[25%] text-left font-semibold">Status</th>
                  <th className="py-3.5 px-3 w-[10%] text-center font-semibold whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {wargaList.map((u, idx) => {
                  const isMe = u.id === me?.id;
                  return (
                    <tr key={u.id} className="hover:bg-secondary/20 transition-colors">
                      <td className="py-3.5 px-3 text-center font-mono text-xs text-muted-foreground align-middle whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-3 text-left font-semibold text-foreground align-middle text-xs">
                        {u.nama}{" "}
                        {isMe && (
                          <span className="text-[10px] text-muted-foreground font-normal">
                            (Anda)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-left text-muted-foreground text-xs align-middle font-mono">
                        {u.nik || "—"}
                      </td>
                      <td className="py-3.5 px-3 text-left align-middle">
                        <Badge
                          variant="secondary"
                          className="rounded-md uppercase text-[10px] font-bold"
                        >
                          {roleLabelMap[u.primary_role] ?? u.primary_role}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg h-8 w-8 p-0"
                          onClick={() => setDetailFor(u)}
                          title="Lihat Semua Atribut"
                        >
                          <Eye className="size-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg h-8 w-8 p-0"
                          onClick={() => setRoleFor(u)}
                          title="Ubah Status Role"
                        >
                          <UserCog className="size-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg h-8 w-8 p-0 text-amber-600 hover:bg-amber-500/10"
                          onClick={() => setPwFor(u)}
                          title="Reset Password Warga"
                        >
                          <KeyRound className="size-3.5" />
                        </Button>
                        {!isMe && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="rounded-lg h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                            onClick={() => setDeleteFor(u)}
                            title="Hapus Warga"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {wargaList.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-muted-foreground">
                      Tidak ada data warga.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Tabel 2: Kelola Pengurus RT */}
      <Card className="p-6 rounded-2xl border bg-card">
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <h3 className="text-lg font-bold tracking-tight">Pengurus RT</h3>
          <Button className="rounded-xl" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4 mr-1" />
            Buat Pengurus RT
          </Button>
        </div>

        {loading ? (
          <TableSkeleton rows={3} cols={5} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] table-fixed text-sm border-collapse">
              <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3.5 px-3 w-[5%] text-center font-semibold whitespace-nowrap">
                    Id
                  </th>
                  <th className="py-3.5 px-3 w-[30%] text-left font-semibold">Nama Pengurus</th>
                  <th className="py-3.5 px-3 w-[30%] text-left font-semibold">Email</th>
                  <th className="py-3.5 px-3 w-[25%] text-left font-semibold">Status</th>
                  <th className="py-3.5 px-3 w-[10%] text-center font-semibold whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {stafList.map((u, idx) => {
                  const isMe = u.id === me?.id;
                  return (
                    <tr key={u.id} className="hover:bg-secondary/20 transition-colors">
                      <td className="py-3.5 px-3 text-center font-mono text-xs text-muted-foreground align-middle whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-3 text-left font-semibold text-foreground align-middle text-xs">
                        {u.nama}{" "}
                        {isMe && (
                          <span className="text-[10px] text-muted-foreground font-normal">
                            (Anda)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-left text-muted-foreground text-xs align-middle">
                        {u.email}
                      </td>
                      <td className="py-3.5 px-3 text-left align-middle">
                        <Badge
                          variant="secondary"
                          className="rounded-md uppercase text-[10px] font-bold"
                        >
                          {roleLabelMap[u.primary_role] ?? u.primary_role}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg h-8 w-8 p-0"
                          onClick={() => setDetailFor(u)}
                          title="Lihat Semua Atribut"
                        >
                          <Eye className="size-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg h-8 w-8 p-0"
                          onClick={() => setRoleFor(u)}
                          title="Ubah Status Role"
                        >
                          <UserCog className="size-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg h-8 w-8 p-0"
                          onClick={() => setPwFor(u)}
                          title="Reset Password"
                        >
                          <KeyRound className="size-3.5" />
                        </Button>
                        {!isMe && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="rounded-lg h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                            onClick={() => setDeleteFor(u)}
                            title="Hapus Pengurus"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {stafList.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                      Tidak ada data pengurus.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Modal Detail Semua Atribut Warga / Pengurus RT */}
      <Dialog open={!!detailFor} onOpenChange={(o) => !o && setDetailFor(null)}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {detailFor?.primary_role === "warga"
                ? "Detail Semua Atribut Warga"
                : "Detail Semua Atribut Pengurus RT"}
            </DialogTitle>
          </DialogHeader>
          {detailFor && (
            <div className="space-y-4 my-2 text-sm">
              <div className="p-4 rounded-xl bg-secondary/30 border grid grid-cols-2 gap-3 text-xs">
                {detailFor.primary_role === "warga" ? (
                  <>
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Nama Lengkap (Sesuai KTP)</p>
                      <p className="font-bold text-foreground mt-0.5">{detailFor.nama}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Nomor Induk Kependudukan (NIK)</p>
                      <p className="font-mono font-semibold text-foreground mt-0.5">
                        {detailFor.nik || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Nomor Kartu Keluarga (KK)</p>
                      <p className="font-mono font-semibold text-foreground mt-0.5">
                        {detailFor.no_kk || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Nomor Telepon / WhatsApp</p>
                      <p className="font-semibold text-foreground mt-0.5">
                        {detailFor.no_hp || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Nomor Rumah</p>
                      <p className="font-semibold text-foreground mt-0.5">
                        {detailFor.blok_rumah || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Tanggal Lahir</p>
                      <p className="font-semibold text-foreground mt-0.5">
                        {detailFor.tanggal_lahir ? formatDDMMYYYY(detailFor.tanggal_lahir) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Jenis Kelamin</p>
                      <p className="font-semibold text-foreground mt-0.5">
                        {detailFor.jenis_kelamin || "—"}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Pekerjaan</p>
                      <p className="font-semibold text-foreground mt-0.5">
                        {detailFor.pekerjaan || "—"}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Kontak Darurat</p>
                      <p className="font-semibold text-foreground mt-0.5">
                        {detailFor.emergency_contact || "—"}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Status Warga</p>
                      <Badge
                        variant="secondary"
                        className="mt-1 rounded-md uppercase text-[10px] font-bold"
                      >
                        {roleLabelMap[detailFor.primary_role] ?? detailFor.primary_role}
                      </Badge>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Nama Pengurus</p>
                      <p className="font-bold text-foreground mt-0.5">{detailFor.nama}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Email</p>
                      <p className="font-semibold text-foreground mt-0.5">{detailFor.email}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Status Pengurus RT</p>
                      <Badge
                        variant="secondary"
                        className="mt-1 rounded-md uppercase text-[10px] font-bold"
                      >
                        {roleLabelMap[detailFor.primary_role] ?? detailFor.primary_role}
                      </Badge>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-xl w-full"
              onClick={() => setDetailFor(null)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
              <Button
                type="submit"
                disabled={kkBusy || kkForm.no_kk.length !== 16}
                className="rounded-xl"
              >
                {kkBusy ? "Memproses…" : editingKK ? "Simpan Perubahan" : "Tambah KK"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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

      <AlertDialog open={!!deleteKkId} onOpenChange={(o) => !o && setDeleteKkId(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Kartu Keluarga (KK)?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini akan menghapus KK beserta seluruh NIK anggota keluarga di dalamnya dari
              Data Warga.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={confirmDeleteKK}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? "Menghapus…" : "Ya, Hapus KK"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteFor} onOpenChange={(o) => !o && setDeleteFor(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Akun Warga {deleteFor?.nama}?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini akan menghapus akun beserta seluruh data terkait dan tidak dapat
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
              {busy ? "Menghapus…" : "Ya, Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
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
    role: "admin" | "bendahara";
  }) => void;
  busy: boolean;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nama, setNama] = useState("");
  const [role, setRole] = useState<"admin" | "bendahara">("admin");
  useEffect(() => {
    if (open) {
      setEmail("");
      setPassword("");
      setNama("");
      setRole("admin");
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Buat Akun Pengurus</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Nama Lengkap</Label>
            <Input
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              className="mt-1 rounded-xl"
            />
          </div>
          <div>
            <Label>Email</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 rounded-xl"
            />
          </div>
          <div>
            <Label>Password (min. 8 karakter)</Label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 rounded-xl"
            />
          </div>
          <div>
            <Label>Status Role Pengurus</Label>
            <Select value={role} onValueChange={(v: "admin" | "bendahara") => setRole(v)}>
              <SelectTrigger className="mt-1 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Ketua RT 008/001</SelectItem>
                <SelectItem value="bendahara">Bendahara RT 008/001</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter className="mt-2">
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            className="rounded-xl"
            disabled={busy || !email || password.length < 8 || !nama}
            onClick={() => onSubmit({ email, password, nama, role })}
          >
            {busy ? "Membuat…" : "Buat Akun Pengurus"}{" "}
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
  target: FullUserRow | null;
  onOpenChange: (v: boolean) => void;
  onConfirm: (r: AppRole) => void;
  busy: boolean;
}) {
  const [role, setRole] = useState<AppRole>("admin");
  useEffect(() => {
    if (target) {
      setRole(target.primary_role === "warga" ? "admin" : target.primary_role);
    }
  }, [target]);
  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Ubah Role {target?.nama}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Status Role Baru</Label>
            <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
              <SelectTrigger className="mt-1.5 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="superadmin">Admin RT 008/001</SelectItem>
                <SelectItem value="admin">Ketua RT 008/001</SelectItem>
                <SelectItem value="bendahara">Bendahara RT 008/001</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter className="mt-2">
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button className="rounded-xl" disabled={busy} onClick={() => onConfirm(role)}>
            Simpan Status Role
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
  target: FullUserRow | null;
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
        <DialogFooter className="mt-2">
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            className="rounded-xl"
            disabled={busy || pw.length < 8}
            onClick={() => onConfirm(pw)}
          >
            Reset Password
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ─────────────────────────────────────────────────────────────
   4. TAB PEMASUKAN
   (bisa edit, hapus, tambah)
───────────────────────────────────────────────────────────── */
type BillRow = {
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

type PaymentRow = {
  id: string;
  bill_id: string;
  user_id: string;
  nominal?: number;
  status: string;
  bukti_url: string | null;
  created_at: string;
};

type WargaRow = {
  id: string;
  nama: string;
  email: string;
};

function SuperAdminPemasukanSection() {
  const getRtWargaListFn = useServerFn(getRtWargaList);
  const [bills, setBills] = useState<BillRow[]>([]);
  const [paymentsList, setPaymentsList] = useState<PaymentRow[]>([]);
  const [wargaList, setWargaList] = useState<WargaRow[]>([]);
  const [paymentMap, setPaymentMap] = useState<
    Map<string, { lunas: number; pending: number; total: number }>
  >(new Map());
  const [loading, setLoading] = useState(true);
  const [previewBuktiUrl, setPreviewBuktiUrl] = useState<string | null>(null);
  const [signedBuktiUrl, setSignedBuktiUrl] = useState<string | null>(null);
  const [infoFor, setInfoFor] = useState<BillRow | null>(null);
  const [deleteFor, setDeleteFor] = useState<BillRow | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!previewBuktiUrl) {
      setSignedBuktiUrl(null);
      return;
    }
    if (previewBuktiUrl.startsWith("http")) {
      setSignedBuktiUrl(previewBuktiUrl);
      return;
    }
    let active = true;
    void supabase.storage
      .from("bukti-pembayaran")
      .createSignedUrl(previewBuktiUrl, 600)
      .then(({ data }) => {
        if (active) setSignedBuktiUrl(data?.signedUrl ?? null);
      });
    return () => {
      active = false;
    };
  }, [previewBuktiUrl]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: bs }, { data: ps }, wargaRes] = await Promise.all([
        supabase
          .from("bills")
          .select("id,judul,deskripsi,nominal,periode,due_date,target_user_id,status,created_at")
          .order("due_date", { ascending: true }),
        supabase.from("payments").select("id,bill_id,user_id,nominal,status,bukti_url,created_at"),
        getRtWargaListFn().catch(() => []),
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
    } catch (err) {
      console.error("Error loading SuperAdminPemasukanSection:", err);
    } finally {
      setLoading(false);
    }
  }, [getRtWargaListFn]);

  useEffect(() => {
    void reload();
    const ch = supabase
      .channel("superadmin-bills")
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
  }, [reload]);

  const wargaName = (id: string | null) =>
    id ? (wargaList.find((w) => w.id === id)?.nama ?? "—") : "Semua Warga";

  const activeBillsCount = bills.filter((b) => b.status === "approved").length;
  const pendingApprovalCount = bills.filter((b) => b.status === "pending_approval").length;

  const totalUnpaid = calculateTotalUnpaid(bills, paymentsList);
  const totalPaid = calculateTotalPaid(bills, paymentsList);

  const remove = async (b: BillRow) => {
    setBusy(true);
    try {
      const { error: payErr } = await supabase.from("payments").delete().eq("bill_id", b.id);
      if (payErr) {
        toast.error(`Gagal menghapus pembayaran terkait: ${payErr.message}`);
        return;
      }

      const { error } = await supabase.from("bills").delete().eq("id", b.id);
      if (error) {
        toast.error((error as Error).message);
        return;
      }
      toast.success("Pemasukan berhasil dihapus");
      setDeleteFor(null);
      void reload();
    } catch (e) {
      toast.error(`Gagal menghapus: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 rounded-2xl border bg-card">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            PEMASUKAN AKTIF
          </p>
          <p className="text-2xl font-extrabold mt-2">{activeBillsCount}</p>
        </Card>
        <Card className="p-5 rounded-2xl border bg-card">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            PENGAJUAN
          </p>
          <p className="text-2xl font-extrabold mt-2 text-warning-foreground">
            {pendingApprovalCount}
          </p>
        </Card>
        <Card className="p-5 rounded-2xl border bg-card">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            TOTAL PEMASUKAN BELUM DIBAYAR
          </p>
          <p className="text-2xl font-extrabold mt-2 text-destructive">{rupiah(totalUnpaid)}</p>
        </Card>
        <Card className="p-5 rounded-2xl border bg-card">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            TOTAL PEMASUKAN SUDAH DIBAYAR
          </p>
          <p className="text-2xl font-extrabold mt-2 text-emerald-600 dark:text-emerald-400">
            {rupiah(totalPaid)}
          </p>
        </Card>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <h3 className="font-bold tracking-tight text-lg">Kelola Pemasukan</h3>
      </div>

      <Card className="rounded-2xl overflow-hidden border bg-card">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={5} cols={9} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] table-fixed text-sm border-collapse">
              <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3 px-3 w-[5%] text-center font-semibold whitespace-nowrap">
                    Id
                  </th>
                  <th className="py-3 px-3 w-[14%] text-left font-semibold">Username</th>
                  <th className="py-3 px-3 w-[15%] text-left font-semibold">Jenis Pemasukan</th>
                  <th className="py-3 px-3 w-[20%] text-left font-semibold">Keterangan</th>
                  <th className="py-3 px-3 w-[10%] text-left font-semibold whitespace-nowrap">
                    Tanggal
                  </th>
                  <th className="py-3 px-3 w-[12%] text-center font-semibold whitespace-nowrap">
                    Nominal
                  </th>
                  <th className="py-3 px-3 w-[10%] text-center font-semibold whitespace-nowrap">
                    Bukti Pembayaran
                  </th>
                  <th className="py-3 px-3 w-[8%] text-center font-semibold whitespace-nowrap">
                    Status
                  </th>
                  <th className="py-3 px-3 w-[6%] text-center font-semibold whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {bills.map((b, idx) => {
                  const relatedPayments = paymentsList.filter((p) => p.bill_id === b.id);
                  const withBukti = relatedPayments.filter((p) => !!p.bukti_url);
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
                        <p className="line-clamp-2 leading-relaxed break-words">
                          {b.deskripsi || "—"}
                        </p>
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
                          className="rounded-lg h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                          onClick={() => setDeleteFor(b)}
                          title="Hapus"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
                {bills.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-xs text-muted-foreground">
                      Belum ada data pemasukan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Dialog Preview Bukti */}
      <Dialog open={!!previewBuktiUrl} onOpenChange={(o) => !o && setPreviewBuktiUrl(null)}>
        <DialogContent className="rounded-2xl max-w-md p-4 text-center">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold mb-2 flex items-center justify-center gap-2">
              <FileText className="size-4 text-primary" />
              Bukti Pembayaran
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 flex flex-col items-center justify-center">
            {signedBuktiUrl ? (
              /\.(pdf)$/i.test(signedBuktiUrl) ? (
                <a
                  href={signedBuktiUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline bg-primary/5 px-3 py-2 rounded-lg border border-primary/20"
                >
                  <FileText className="size-4" /> Buka lampiran PDF
                </a>
              ) : (
                <img
                  src={signedBuktiUrl}
                  alt="Bukti Pembayaran"
                  className="w-full h-auto max-h-96 object-contain rounded-xl border"
                />
              )
            ) : (
              <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin text-primary" />
                Memuat bukti pembayaran…
              </div>
            )}
          </div>
          <DialogFooter className="mt-3">
            <Button
              variant="outline"
              className="rounded-xl w-full"
              onClick={() => setPreviewBuktiUrl(null)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!infoFor} onOpenChange={(o) => !o && setInfoFor(null)}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle>Detail Tagihan</DialogTitle>
          </DialogHeader>
          {infoFor && <BillInfoDetail bill={infoFor as unknown} wargaList={wargaList as unknown} />}
        </DialogContent>
      </Dialog>

      {/* Modal Hapus Pemasukan */}
      <AlertDialog open={!!deleteFor} onOpenChange={(o) => !o && setDeleteFor(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Data Pemasukan?</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus data pemasukan &quot;{deleteFor?.judul}&quot;?
              Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={() => deleteFor && void remove(deleteFor)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? "Menghapus…" : "Ya, Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

type ExpenseItem = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  amount: number;
  receipt_url: string | null;
  requested_by: string;
  approved_by: string | null;
  status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  finance_transaction_id?: string | null;
  created_at: string;
  approved_at: string | null;
};

type ExpenseItemWithRequester = ExpenseItem & {
  requester?: { nama: string | null } | null;
};

function SuperAdminPengeluaranSection() {
  const [items, setItems] = useState<ExpenseItemWithRequester[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteExpense, setDeleteExpense] = useState<ExpenseItemWithRequester | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<ExpenseRequest | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: requests }, { data: profs }] = await Promise.all([
        supabase.from("expense_requests").select("*").order("created_at", { ascending: false }),
        supabase.from("profiles").select("id,nama"),
      ]);
      const profMap = new Map((profs ?? []).map((p: { id: string; nama: string }) => [p.id, p]));
      const merged = (requests ?? []).map((r: Record<string, unknown>) => ({
        ...r,
        requester: profMap.get(r.requested_by as string) ?? null,
      })) as ExpenseItemWithRequester[];
      setItems(merged);
    } catch (err) {
      console.error("Error loading SuperAdminPengeluaranSection:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    const ch = supabase
      .channel("superadmin-expense-requests")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expense_requests" },
        () => void reload(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [reload]);

  const stats = {
    pending: items.filter((i) => i.status === "pending").length,
    approved: items.filter((i) => i.status === "approved").length,
    rejected: items.filter((i) => i.status === "rejected").length,
  };
  const totalApprovedAmount = items
    .filter((i) => i.status === "approved")
    .reduce((s, i) => s + Number(i.amount), 0);

  const doDelete = async () => {
    if (!deleteExpense) return;
    setBusy(true);
    try {
      if (deleteExpense.finance_transaction_id) {
        await supabase
          .from("finance_transactions")
          .delete()
          .eq("id", deleteExpense.finance_transaction_id);
      }
      const { error } = await supabase.from("expense_requests").delete().eq("id", deleteExpense.id);
      if (error) {
        toast.error("Gagal menghapus pengeluaran", { description: (error as Error).message });
      } else {
        toast.success("Pengeluaran berhasil dihapus");
      }
    } catch (e) {
      toast.error("Gagal menghapus pengeluaran", { description: (e as Error).message });
    } finally {
      setDeleteExpense(null);
      setBusy(false);
      void reload();
    }
  };

  return (
    <div className="space-y-5">
      {/* 3 Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 rounded-2xl border bg-card">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Total Pengeluaran
          </p>
          <p className="text-2xl font-extrabold mt-2">{items.length}</p>
        </Card>
        <Card className="p-5 rounded-2xl border bg-card">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Menunggu Persetujuan
          </p>
          <p className="text-2xl font-extrabold mt-2 text-warning-foreground">{stats.pending}</p>
        </Card>
        <Card className="p-5 rounded-2xl border bg-card">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Total Pengeluaran Disetujui
          </p>
          <p className="text-2xl font-extrabold mt-2 text-destructive">
            {rupiah(totalApprovedAmount)}
          </p>
        </Card>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <h3 className="font-bold tracking-tight text-lg">Kelola Pengeluaran</h3>
      </div>

      <Card className="rounded-2xl overflow-hidden border bg-card">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={5} cols={9} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] table-fixed text-sm border-collapse">
              <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3 px-3 w-[5%] text-center font-semibold whitespace-nowrap">
                    Id
                  </th>
                  <th className="py-3 px-3 w-[14%] text-left font-semibold">Username</th>
                  <th className="py-3 px-3 w-[15%] text-left font-semibold">Jenis Pengeluaran</th>
                  <th className="py-3 px-3 w-[20%] text-left font-semibold">Keterangan</th>
                  <th className="py-3 px-3 w-[10%] text-left font-semibold whitespace-nowrap">
                    Tanggal
                  </th>
                  <th className="py-3 px-3 w-[12%] text-center font-semibold whitespace-nowrap">
                    Nominal
                  </th>
                  <th className="py-3 px-3 w-[10%] text-center font-semibold whitespace-nowrap">
                    Bukti Pembayaran
                  </th>
                  <th className="py-3 px-3 w-[8%] text-center font-semibold whitespace-nowrap">
                    Status
                  </th>
                  <th className="py-3 px-3 w-[6%] text-center font-semibold whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((it, idx) => (
                  <tr key={it.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="py-3 px-3 text-center text-xs font-mono text-muted-foreground align-middle whitespace-nowrap">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3 text-left align-middle">
                      <p
                        className="font-semibold text-foreground leading-tight text-xs truncate"
                        title={it.requester?.nama ?? "Semua Warga"}
                      >
                        {it.requester?.nama ?? "Semua Warga"}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-left align-middle">
                      <p className="font-semibold text-foreground leading-tight text-xs break-words">
                        {it.category}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-left text-muted-foreground text-xs align-middle">
                      <p className="line-clamp-2 leading-relaxed break-words">
                        {it.description || "—"}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-left text-muted-foreground text-xs align-middle whitespace-nowrap">
                      {it.created_at ? formatDDMMYYYY(it.created_at.split("T")[0]) : "—"}
                    </td>
                    <td className="py-3 px-3 text-center font-semibold text-xs text-destructive align-middle whitespace-nowrap">
                      - {rupiah(Number(it.amount))}
                    </td>
                    <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[10px] font-semibold gap-1 px-2 rounded-lg text-primary border-primary/30 hover:bg-primary/10"
                        onClick={() => setSelectedExpense(it as unknown as ExpenseRequest)}
                        title="Lihat Bukti"
                      >
                        <FileText className="size-3.5" />
                        Lihat Bukti
                      </Button>
                    </td>
                    <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                      {it.status === "pending" && (
                        <Badge className="bg-amber-500/10 text-amber-600 border-amber-200 rounded-md text-[9px] uppercase font-bold tracking-wider px-1.5 py-0">
                          Pengajuan
                        </Badge>
                      )}
                      {it.status === "approved" && (
                        <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200 rounded-md text-[9px] uppercase font-bold tracking-wider px-1.5 py-0">
                          Disetujui
                        </Badge>
                      )}
                      {it.status === "rejected" && (
                        <Badge className="bg-rose-500/10 text-rose-600 border-rose-200 rounded-md text-[9px] uppercase font-bold tracking-wider px-1.5 py-0">
                          Ditolak
                        </Badge>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-lg h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                        onClick={() => setDeleteExpense(it)}
                        title="Hapus Pengeluaran"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-xs text-muted-foreground">
                      Belum ada data pengeluaran.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Dialog Detail / Bukti Pengeluaran */}
      <ExpenseDetailDialog
        expense={selectedExpense}
        open={selectedExpense !== null}
        onOpenChange={(v) => {
          if (!v) setSelectedExpense(null);
        }}
      />

      {/* Modal Hapus Pengeluaran */}
      <AlertDialog open={!!deleteExpense} onOpenChange={(o) => !o && setDeleteExpense(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Data Pengeluaran?</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus pengeluaran &quot;{deleteExpense?.title}&quot;?
              Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={doDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? "Menghapus…" : "Ya, Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   6. TAB LAPORAN KEUANGAN
───────────────────────────────────────────────────────────── */
const PAGE = 10;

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
          disabled={page >= pageCount - 1}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}

function SuperAdminLaporanSection() {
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
              <tr class="section-title">
                <td class="text-center font-bold">I.</td>
                <td class="font-bold">SALDO BULAN SEBELUMNYA</td>
                <td></td>
                <td></td>
                <td class="text-right font-bold">${formatRupiah(startBalance)}</td>
              </tr>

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
                  <Label htmlFor="exportMonthSuperAdmin">Pilih Bulan/Periode</Label>
                  <Select value={exportMonth} onValueChange={setExportMonth}>
                    <SelectTrigger id="exportMonthSuperAdmin" className="rounded-xl mt-1">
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
      .channel("laporan-riwayat-realtime-superadmin")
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
              <th className="py-3 px-3 w-[5%] text-center font-semibold whitespace-nowrap">Id</th>
              <th className="py-3 px-3 w-[14%] text-left font-semibold">Username</th>
              <th className="py-3 px-3 w-[15%] text-left font-semibold">
                {typeFilter === "keluar" ? "Jenis Pengeluaran" : "Jenis Pemasukan"}
              </th>
              <th className="py-3 px-3 w-[20%] text-left font-semibold">Keterangan</th>
              <th className="py-3 px-3 w-[10%] text-left font-semibold whitespace-nowrap">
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
              <th className="py-3 px-3 w-[6%] text-center font-semibold whitespace-nowrap">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-xs text-muted-foreground">
                  <div className="flex items-center justify-center gap-1.5">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    Memuat transaksi...
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-xs text-muted-foreground">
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
                  <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-lg h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                      title="Detail Transaksi"
                      onClick={() => it.buktiUrl && setPreviewReceiptUrl(it.buktiUrl)}
                    >
                      <Eye className="size-4" />
                    </Button>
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

/* ─────────────────────────────────────────────────────────────
   7. TAB LAYANAN
───────────────────────────────────────────────────────────── */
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

function SuperAdminLayananSection() {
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
    setItems(
      reqsList.map((r) => ({
        ...r,
        profiles: profMap.get(r.user_id ?? "") ?? null,
      })) as LayananRow[],
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const updateStatus = async (id: string, status: "disetujui" | "ditolak") => {
    await supabase
      .from("data_warga" as never)
      .update({ status, handled_by: user?.id, handled_at: new Date().toISOString() })
      .eq("id", id);
    toast.success(
      status === "disetujui"
        ? "Pengajuan layanan disetujui & ditandatangani"
        : "Pengajuan layanan ditolak",
    );
    setSelectedLayanan(null);
    void reload();
  };

  const statusStyle = (s: string) => {
    if (s === "disetujui") return "bg-emerald-500/10 text-emerald-600 border-emerald-200";
    if (s === "ditolak") return "bg-rose-500/10 text-rose-600 border-rose-200";
    return "bg-amber-500/10 text-amber-600 border-amber-200";
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Kelola Layanan</h2>
      </div>

      <Card className="rounded-2xl overflow-hidden border">
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] table-fixed text-sm">
              <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3 px-4 w-[8%] text-center font-semibold">Id</th>
                  <th className="py-3 px-4 w-[22%] text-left font-semibold">Jenis Layanan</th>
                  <th className="py-3 px-4 w-[32%] text-left font-semibold">Keterangan</th>
                  <th className="py-3 px-4 w-[14%] text-center font-semibold whitespace-nowrap">
                    Tanggal
                  </th>
                  <th className="py-3 px-4 w-[12%] text-center font-semibold whitespace-nowrap">
                    Status
                  </th>
                  <th className="py-3 px-4 w-[12%] text-center font-semibold whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((it, idx) => (
                  <tr key={it.id} className="hover:bg-secondary/20 transition">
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
                    <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                      {it.status === "menunggu" ? (
                        <Button
                          size="sm"
                          className="rounded-xl h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => setSelectedLayanan(it)}
                        >
                          <CheckCircle2 className="size-3.5 mr-1" /> Process
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg h-8 w-8 p-0"
                          onClick={() => setSelectedLayanan(it)}
                          title="Detail"
                        >
                          <Eye className="size-4" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12">
                      <EmptyState
                        icon={ClipboardList}
                        title="Belum ada pengajuan layanan"
                        description="Pengajuan surat dari warga akan muncul di sini."
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog open={!!selectedLayanan} onOpenChange={(o) => !o && setSelectedLayanan(null)}>
        <DialogContent className="rounded-2xl max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="flex flex-row items-center justify-between pb-2 border-b">
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <ClipboardList className="size-5 text-foreground" />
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

/* ─────────────────────────────────────────────────────────────
   8. TAB PENGADUAN
───────────────────────────────────────────────────────────── */
function SuperAdminPengaduanSection() {
  const [complaints, setComplaints] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from("complaints")
      .select("id,judul,deskripsi,status,foto_url,created_at,user_id,profiles(nama,blok_rumah)")
      .order("created_at", { ascending: false });

    if (statusFilter !== "all") query = query.eq("status", statusFilter as never);

    const { data } = await query;
    setComplaints(data ?? []);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase
      .from("complaints")
      .update({ status: status as unknown })
      .eq("id", id);
    if (error) {
      toast.error("Gagal memperbarui status pengaduan");
    } else {
      toast.success("Status pengaduan diperbarui");
      setSelected(null);
      void reload();
    }
  };

  const doDelete = async (id: string) => {
    if (!confirm("Hapus pengaduan ini?")) return;
    await supabase.from("complaints").delete().eq("id", id);
    toast.success("Pengaduan dihapus");
    setSelected(null);
    void reload();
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
        {loading ? (
          <TableSkeleton rows={4} cols={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] table-fixed text-sm">
              <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3 px-4 w-[8%] text-center font-semibold">Id</th>
                  <th className="py-3 px-4 w-[22%] text-left font-semibold">Username</th>
                  <th className="py-3 px-4 w-[32%] text-left font-semibold">Keterangan</th>
                  <th className="py-3 px-4 w-[14%] text-center font-semibold whitespace-nowrap">
                    Tanggal
                  </th>
                  <th className="py-3 px-4 w-[12%] text-center font-semibold whitespace-nowrap">
                    Status
                  </th>
                  <th className="py-3 px-4 w-[12%] text-center font-semibold whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {complaints.map((c, idx) => (
                  <tr key={c.id} className="hover:bg-secondary/20 transition">
                    <td className="py-3 px-4 text-center text-xs font-semibold text-muted-foreground align-middle">
                      {idx + 1}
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
                        className={`rounded-md text-[10px] uppercase font-bold border px-2 py-0.5 ${
                          c.status === "completed"
                            ? "bg-emerald-500/10 text-emerald-600 border-emerald-200"
                            : c.status === "processing"
                              ? "bg-blue-500/10 text-blue-600 border-blue-200"
                              : "bg-amber-500/10 text-amber-600 border-amber-200"
                        }`}
                      >
                        {c.status === "completed"
                          ? "Selesai"
                          : c.status === "processing"
                            ? "Proses"
                            : "Menunggu"}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg h-8 w-8 p-0"
                          title="Detail"
                          onClick={() => setSelected(c)}
                        >
                          <Eye className="size-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-lg h-8 w-8 p-0 text-destructive"
                          title="Hapus"
                          onClick={() => doDelete(c.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {complaints.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12">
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
        )}
      </Card>

      {/* Modal Detail & Respons Pengaduan */}
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle>Detail Pengaduan Warga</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3 text-sm my-1">
              <div className="p-3 rounded-xl bg-secondary/30 border space-y-1 text-xs">
                <p>
                  <span className="text-muted-foreground">Pelapor:</span>{" "}
                  <strong>{selected.profiles?.nama}</strong> (Blok{" "}
                  {selected.profiles?.blok_rumah ?? "—"})
                </p>
                <p>
                  <span className="text-muted-foreground">Tanggal:</span>{" "}
                  {formatDDMMYYYY(selected.created_at.split("T")[0])}
                </p>
                <p>
                  <span className="text-muted-foreground">Status Saat Ini:</span>{" "}
                  <Badge
                    variant="secondary"
                    className="ml-1 rounded-md text-[10px] uppercase font-bold"
                  >
                    {selected.status}
                  </Badge>
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-1">
                  Judul & Isi Pengaduan:
                </p>
                <p className="font-bold text-foreground text-sm">{selected.judul}</p>
                <p className="p-3 rounded-xl bg-card border text-xs leading-relaxed mt-1">
                  {selected.deskripsi}
                </p>
              </div>

              {selected.foto_url && (
                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1">
                    Lampiran Foto Bukti:
                  </p>
                  <img
                    src={selected.foto_url}
                    alt="Bukti"
                    className="w-full h-auto max-h-48 object-cover rounded-xl border"
                  />
                </div>
              )}

              <div>
                <Label className="text-xs">Ubah Status Pengaduan</Label>
                <div className="flex gap-2 mt-1.5">
                  <Button
                    size="sm"
                    variant={selected.status === "pending" ? "default" : "outline"}
                    className="rounded-xl flex-1 text-xs"
                    onClick={() => updateStatus(selected.id, "pending")}
                  >
                    Menunggu
                  </Button>
                  <Button
                    size="sm"
                    variant={selected.status === "processing" ? "default" : "outline"}
                    className="rounded-xl flex-1 text-xs"
                    onClick={() => updateStatus(selected.id, "processing")}
                  >
                    Proses
                  </Button>
                  <Button
                    size="sm"
                    variant={selected.status === "completed" ? "default" : "outline"}
                    className="rounded-xl flex-1 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => updateStatus(selected.id, "completed")}
                  >
                    Selesai
                  </Button>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-xl w-full"
              onClick={() => setSelected(null)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   9. TAB PENGATURAN RT
───────────────────────────────────────────────────────────── */
function SuperAdminPengaturanSection() {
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
        updated_at: new Date().toISOString(),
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

  if (loading) {
    return (
      <Card className="p-6 rounded-2xl border bg-card max-w-2xl">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </Card>
    );
  }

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
                placeholder="DANA"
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
