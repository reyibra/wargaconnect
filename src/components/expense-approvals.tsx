import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { rupiah, tanggalSingkat, waktuRelatif } from "@/lib/format";
import {
  Plus,
  Loader2,
  CheckCircle2,
  X,
  Eye,
  ShieldCheck,
  Clock,
  AlertCircle,
  Upload,
  Receipt,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";

export type ExpenseRequest = {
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
  created_at: string;
  approved_at: string | null;
  requester?: { nama: string | null; blok_rumah: string | null } | null;
  approver?: { nama: string | null } | null;
};

function useExpenseRequests() {
  const [items, setItems] = useState<ExpenseRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    // ponytail: split into plain queries to avoid embedded join RLS issues
    const [{ data: requests }, { data: profs }] = await Promise.all([
      supabase.from("expense_requests").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("id,nama,blok_rumah"),
    ]);
    const profMap = new Map(
      (profs ?? []).map((p: { id: string; nama: string; blok_rumah: string | null }) => [p.id, p]),
    );
    const merged = (requests ?? []).map((r: Record<string, unknown>) => ({
      ...r,
      requester: profMap.get(r.requested_by as string) ?? null,
      approver: r.approved_by ? (profMap.get(r.approved_by as string) ?? null) : null,
    })) as ExpenseRequest[];
    setItems(merged);
    setLoading(false);
  };

  useEffect(() => {
    void reload();
    const ch = supabase
      .channel("expense-requests-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expense_requests" },
        () => void reload(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, []);

  return { items, loading, reload };
}

async function signReceipt(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from("expense-receipts").createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}

function StatusBadge({ status }: { status: ExpenseRequest["status"] }) {
  const map = {
    pending: { label: "Menunggu", cls: "bg-warning/15 text-warning-foreground" },
    approved: { label: "Disetujui", cls: "bg-success/15 text-success" },
    rejected: { label: "Ditolak", cls: "bg-destructive/10 text-destructive" },
  } as const;
  const v = map[status];
  return <Badge className={`rounded-md uppercase text-[10px] ${v.cls}`}>{v.label}</Badge>;
}

/* ====================================================================
   BENDAHARA — Pengajuan Pengeluaran
   ==================================================================== */
export function BendaharaExpenseSection() {
  const { items, loading } = useExpenseRequests();
  const { user } = useAuth();
  const [openNew, setOpenNew] = useState(false);

  const myItems = useMemo(
    () => items.filter((i) => i.requested_by === user?.id),
    [items, user?.id],
  );
  const stats = {
    pending: myItems.filter((i) => i.status === "pending").length,
    approved: myItems.filter((i) => i.status === "approved").length,
    rejected: myItems.filter((i) => i.status === "rejected").length,
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="size-3.5 text-warning-foreground" /> Pengajuan Pending
          </div>
          <p className="text-2xl font-extrabold mt-2 text-warning-foreground">{stats.pending}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <CheckCircle2 className="size-3.5 text-success" /> Disetujui
          </div>
          <p className="text-2xl font-extrabold mt-2 text-success">{stats.approved}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <X className="size-3.5 text-destructive" /> Ditolak
          </div>
          <p className="text-2xl font-extrabold mt-2 text-destructive">{stats.rejected}</p>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold tracking-tight">Pengajuan Pengeluaran</h3>
          <p className="text-xs text-muted-foreground">
            Pengeluaran kas wajib melalui persetujuan Admin RT sebelum mempengaruhi saldo.
          </p>
        </div>
        <Button className="rounded-xl" onClick={() => setOpenNew(true)}>
          <Plus className="size-4 mr-1" /> Ajukan Pengeluaran
        </Button>
      </div>

      <Tabs defaultValue="pending">
        <TabsList className="rounded-xl">
          <TabsTrigger value="pending" className="rounded-lg">
            Pending ({stats.pending})
          </TabsTrigger>
          <TabsTrigger value="approved" className="rounded-lg">
            Disetujui ({stats.approved})
          </TabsTrigger>
          <TabsTrigger value="rejected" className="rounded-lg">
            Ditolak ({stats.rejected})
          </TabsTrigger>
        </TabsList>
        {(["pending", "approved", "rejected"] as const).map((s) => (
          <TabsContent key={s} value={s} className="space-y-3 mt-4">
            {loading && <p className="text-xs text-muted-foreground py-6 text-center">Memuat…</p>}
            {!loading && myItems.filter((i) => i.status === s).length === 0 && (
              <EmptyState
                icon={Receipt}
                title={`Belum ada pengajuan ${s === "pending" ? "menunggu" : s === "approved" ? "disetujui" : "ditolak"}`}
              />
            )}
            {myItems
              .filter((i) => i.status === s)
              .map((it) => (
                <ExpenseRow key={it.id} it={it} canDecide={false} />
              ))}
          </TabsContent>
        ))}
      </Tabs>

      <NewExpenseDialog open={openNew} onOpenChange={setOpenNew} />
    </div>
  );
}

/* ====================================================================
   ADMIN — Persetujuan Pengeluaran
   ==================================================================== */
export function AdminExpenseApprovalSection() {
  const { items, loading } = useExpenseRequests();

  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const pending = items.filter((i) => i.status === "pending");
  const approvedThisMonth = items.filter(
    (i) => i.status === "approved" && i.approved_at && new Date(i.approved_at) >= monthStart,
  );
  const rejectedThisMonth = items.filter(
    (i) => i.status === "rejected" && i.approved_at && new Date(i.approved_at) >= monthStart,
  );
  const totalPendingAmount = pending.reduce((s, i) => s + Number(i.amount), 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="p-5 rounded-2xl bg-warning/10 border-warning/30">
          <div className="flex items-center gap-2 text-xs text-warning-foreground">
            <AlertCircle className="size-3.5" /> Menunggu Persetujuan
          </div>
          <p className="text-2xl font-extrabold mt-2">{pending.length}</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {rupiah(totalPendingAmount)} total
          </p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <CheckCircle2 className="size-3.5 text-success" /> Disetujui Bulan Ini
          </div>
          <p className="text-2xl font-extrabold mt-2 text-success">{approvedThisMonth.length}</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {rupiah(approvedThisMonth.reduce((s, i) => s + Number(i.amount), 0))}
          </p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <X className="size-3.5 text-destructive" /> Ditolak Bulan Ini
          </div>
          <p className="text-2xl font-extrabold mt-2 text-destructive">
            {rejectedThisMonth.length}
          </p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-info" /> Total Pengajuan
          </div>
          <p className="text-2xl font-extrabold mt-2">{items.length}</p>
        </Card>
      </div>

      <Tabs defaultValue="pending">
        <TabsList className="rounded-xl">
          <TabsTrigger value="pending" className="rounded-lg">
            Menunggu ({pending.length})
          </TabsTrigger>
          <TabsTrigger value="approved" className="rounded-lg">
            Disetujui ({items.filter((i) => i.status === "approved").length})
          </TabsTrigger>
          <TabsTrigger value="rejected" className="rounded-lg">
            Ditolak ({items.filter((i) => i.status === "rejected").length})
          </TabsTrigger>
          <TabsTrigger value="all" className="rounded-lg">
            Semua ({items.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-3 mt-4">
          {loading && <p className="text-xs text-muted-foreground py-6 text-center">Memuat…</p>}
          {!loading && pending.length === 0 && (
            <EmptyState
              icon={ShieldCheck}
              title="Tidak ada pengajuan menunggu"
              description="Pengajuan pengeluaran baru akan muncul di sini."
            />
          )}
          {pending.map((it) => (
            <ExpenseRow key={it.id} it={it} canDecide />
          ))}
        </TabsContent>

        {(["approved", "rejected", "all"] as const).map((tab) => {
          const list = tab === "all" ? items : items.filter((i) => i.status === tab);
          return (
            <TabsContent key={tab} value={tab} className="space-y-3 mt-4">
              {list.length === 0 && (
                <EmptyState
                  icon={Receipt}
                  title="Belum ada riwayat"
                  description="Riwayat pengajuan akan muncul di sini."
                />
              )}
              {list.map((it) => (
                <ExpenseRow key={it.id} it={it} canDecide={false} />
              ))}
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
}

/* ====================================================================
   Shared row
   ==================================================================== */
function ExpenseRow({ it, canDecide }: { it: ExpenseRequest; canDecide: boolean }) {
  const { user } = useAuth();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [openReceipt, setOpenReceipt] = useState(false);
  const [openReject, setOpenReject] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const viewReceipt = async () => {
    if (!it.receipt_url) return;
    if (!signedUrl) {
      const url = await signReceipt(it.receipt_url);
      setSignedUrl(url);
    }
    setOpenReceipt(true);
  };

  const approve = async () => {
    setBusy(true);
    const { error } = await supabase
      .from("expense_requests")
      .update({ status: "approved", approved_by: user?.id })
      .eq("id", it.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Pengeluaran disetujui & masuk kas");
  };

  const reject = async () => {
    if (!reason.trim()) {
      toast.error("Alasan penolakan wajib diisi");
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("expense_requests")
      .update({ status: "rejected", approved_by: user?.id, rejection_reason: reason.trim() })
      .eq("id", it.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Pengajuan ditolak");
    setOpenReject(false);
    setReason("");
  };

  return (
    <Card className="p-5 rounded-2xl">
      <div className="flex items-start gap-4 flex-wrap">
        <div className="size-11 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center">
          <Receipt className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-bold">{it.title}</p>
            <Badge variant="secondary" className="rounded-md text-[10px]">
              {it.category}
            </Badge>
            <StatusBadge status={it.status} />
          </div>
          {it.description && <p className="text-xs text-muted-foreground mt-1">{it.description}</p>}
          <p className="text-[11px] text-muted-foreground mt-1">
            Diajukan oleh <b>{it.requester?.nama ?? "—"}</b>
            {it.requester?.blok_rumah ? ` • ${it.requester.blok_rumah}` : ""} •{" "}
            {waktuRelatif(it.created_at)}
          </p>
          {it.status !== "pending" && (
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {it.status === "approved" ? "Disetujui" : "Ditolak"} oleh{" "}
              <b>{it.approver?.nama ?? "—"}</b>
              {it.approved_at ? ` • ${tanggalSingkat(it.approved_at)}` : ""}
            </p>
          )}
          {it.status === "rejected" && it.rejection_reason && (
            <div className="mt-2 rounded-lg bg-destructive/5 border border-destructive/20 px-3 py-2 text-xs text-destructive">
              <b>Alasan penolakan:</b> {it.rejection_reason}
            </div>
          )}
        </div>
        <div className="text-right">
          <p className="text-xl font-extrabold text-destructive">- {rupiah(Number(it.amount))}</p>
          <div className="flex gap-2 mt-2 justify-end flex-wrap">
            {it.receipt_url && (
              <Button size="sm" variant="outline" className="rounded-xl" onClick={viewReceipt}>
                <Eye className="size-3.5 mr-1" /> Bukti
              </Button>
            )}
            {canDecide && it.status === "pending" && (
              <>
                <Button
                  size="sm"
                  className="rounded-xl bg-success text-success-foreground hover:bg-success/90"
                  disabled={busy}
                  onClick={approve}
                >
                  <CheckCircle2 className="size-3.5 mr-1" /> Setujui
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl"
                  disabled={busy}
                  onClick={() => setOpenReject(true)}
                >
                  <X className="size-3.5 mr-1" /> Tolak
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      <Dialog open={openReceipt} onOpenChange={setOpenReceipt}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle>Bukti Pengeluaran</DialogTitle>
          </DialogHeader>
          {signedUrl ? (
            /\.(pdf)$/i.test(signedUrl) ? (
              <a
                href={signedUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-primary underline"
              >
                Buka dokumen PDF
              </a>
            ) : (
              <img src={signedUrl} alt="bukti" className="rounded-xl w-full" />
            )
          ) : (
            <p className="text-sm text-muted-foreground">Memuat…</p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={openReject} onOpenChange={setOpenReject}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Tolak Pengajuan</DialogTitle>
            <DialogDescription>
              Berikan alasan penolakan agar Bendahara dapat menindaklanjuti.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Contoh: nominal tidak sesuai bukti, kategori salah, …"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            className="rounded-xl"
          />
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setOpenReject(false)}>
              Batal
            </Button>
            <Button
              variant="destructive"
              className="rounded-xl"
              disabled={busy || !reason.trim()}
              onClick={reject}
            >
              {busy ? (
                <>
                  <Loader2 className="size-3.5 animate-spin mr-1.5" />
                  Memproses…
                </>
              ) : (
                "Tolak Pengajuan"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/* ====================================================================
   Bendahara — Submit Dialog
   ==================================================================== */
const KATEGORI_PENGELUARAN = [
  "Operasional",
  "Kebersihan",
  "Keamanan",
  "Perbaikan",
  "Kegiatan",
  "Sosial",
  "Lain-lain",
];

function NewExpenseDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Operasional");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [saldoKas, setSaldoKas] = useState<number | null>(null);

  // Fetch saldo kas when dialog opens
  useEffect(() => {
    if (!open) return;
    (async () => {
      const { data } = await supabase.from("finance_transactions").select("tipe,nominal");
      const masuk = (data ?? [])
        .filter((t: { tipe: string }) => t.tipe === "masuk")
        .reduce((s: number, t: { nominal: number }) => s + Number(t.nominal), 0);
      const keluar = (data ?? [])
        .filter((t: { tipe: string }) => t.tipe === "keluar")
        .reduce((s: number, t: { nominal: number }) => s + Number(t.nominal), 0);
      setSaldoKas(masuk - keluar);
    })();
  }, [open]);

  const reset = () => {
    setTitle("");
    setCategory("Operasional");
    setAmount("");
    setDescription("");
    setFile(null);
  };

  const amountNum = Number(amount);
  const exceedsSaldo = saldoKas !== null && amountNum > 0 && amountNum > saldoKas;

  const submit = async () => {
    if (!user) return;
    if (!title.trim()) {
      toast.error("Judul pengeluaran wajib diisi");
      return;
    }
    if (!amount || Number(amount) <= 0) {
      toast.error("Nominal wajib diisi dan harus lebih dari 0");
      return;
    }
    if (saldoKas !== null && Number(amount) > saldoKas) {
      toast.error("Nominal melebihi saldo kas RT", {
        description: `Saldo tersedia: ${rupiah(saldoKas)}`,
      });
      return;
    }
    setBusy(true);
    try {
      let receiptPath: string | null = null;
      if (file) {
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
        const path = `${user.id}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("expense-receipts")
          .upload(path, file, { upsert: false, contentType: file.type });
        if (upErr) throw upErr;
        receiptPath = path;
      }
      const { error } = await supabase.from("expense_requests").insert({
        title: title.trim(),
        description: description.trim() || null,
        category,
        amount: Number(amount),
        receipt_url: receiptPath,
        requested_by: user.id,
      });
      if (error) throw error;
      toast.success("Pengajuan terkirim, menunggu persetujuan Admin");
      reset();
      onOpenChange(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Gagal mengirim pengajuan";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>Ajukan Pengeluaran Kas</DialogTitle>
          <DialogDescription>
            Pengajuan akan ditinjau Admin RT. Saldo kas hanya berubah setelah disetujui.
          </DialogDescription>
        </DialogHeader>
        {saldoKas !== null && (
          <div
            className={`rounded-xl p-3 text-sm ${exceedsSaldo ? "bg-destructive/10 border border-destructive/20 text-destructive" : "bg-secondary"}`}
          >
            <span className="font-semibold">Saldo kas tersedia:</span> {rupiah(saldoKas)}
          </div>
        )}
        <div className="space-y-3">
          <div>
            <Label>Judul Pengeluaran</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Pembelian lampu jalan"
              className="mt-1.5 rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Kategori</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full h-10 rounded-xl border border-input bg-background px-3 text-sm"
              >
                {KATEGORI_PENGELUARAN.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Nominal (Rp)</Label>
              <Input
                type="number"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={`mt-1.5 rounded-xl ${exceedsSaldo ? "border-destructive focus-visible:ring-destructive" : ""}`}
              />
              {exceedsSaldo && (
                <p className="text-[11px] text-destructive mt-1">Melebihi saldo kas RT</p>
              )}
            </div>
          </div>
          <div>
            <Label>Deskripsi</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="mt-1.5 rounded-xl"
              placeholder="Detail penggunaan dana..."
            />
          </div>
          <div>
            <Label>Lampiran Bukti (opsional)</Label>
            <label className="mt-1.5 flex items-center gap-2 rounded-xl border border-dashed border-input px-3 py-2.5 text-sm cursor-pointer hover:bg-secondary/50">
              <Upload className="size-4 text-muted-foreground" />
              <span className="text-muted-foreground truncate">
                {file ? file.name : "Pilih file (gambar / PDF)"}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            className="rounded-xl"
            disabled={busy || !title.trim() || !amount || Number(amount) <= 0 || exceedsSaldo}
            onClick={submit}
          >
            {busy ? (
              <>
                <Loader2 className="size-3.5 animate-spin mr-1.5" />
                Mengirim...
              </>
            ) : (
              <>
                <FileText className="size-3.5 mr-1.5" />
                Kirim Pengajuan
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
