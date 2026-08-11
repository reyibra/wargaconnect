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
import {
  rupiah,
  tanggalSingkat,
  waktuRelatif,
  formatDDMMYYYY,
  formatRibuan,
  parseRibuan,
} from "@/lib/format";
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
  Pencil,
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
  finance_transaction_id?: string | null;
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
  const { items, loading, reload } = useExpenseRequests();
  const { user } = useAuth();
  const [openNew, setOpenNew] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<ExpenseRequest | null>(null);
  const [editExpense, setEditExpense] = useState<ExpenseRequest | null>(null);

  const myItems = useMemo(
    () => items.filter((i) => i.requested_by === user?.id),
    [items, user?.id],
  );
  const stats = {
    pending: myItems.filter((i) => i.status === "pending").length,
    approved: myItems.filter((i) => i.status === "approved").length,
    rejected: myItems.filter((i) => i.status === "rejected").length,
  };
  const totalApprovedAmount = useMemo(
    () => myItems.filter((i) => i.status === "approved").reduce((s, i) => s + Number(i.amount), 0),
    [myItems],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 rounded-2xl">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Total Pengeluaran
          </p>
          <p className="text-2xl font-extrabold mt-2">{myItems.length}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Menunggu Persetujuan
          </p>
          <p className="text-2xl font-extrabold mt-2 text-warning-foreground">{stats.pending}</p>
        </Card>
        <Card className="p-5 rounded-2xl">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
            Total Pengeluaran Disetujui
          </p>
          <p className="text-2xl font-extrabold mt-2 text-destructive">
            {rupiah(totalApprovedAmount)}
          </p>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold tracking-tight">Daftar Pengeluaran</h3>
        </div>
        <Button className="rounded-xl" onClick={() => setOpenNew(true)}>
          <Plus className="size-4 mr-1" /> Buat Pengeluaran
        </Button>
      </div>

      <div className="space-y-3">
        {loading && <p className="text-xs text-muted-foreground py-6 text-center">Memuat…</p>}
        {!loading && (
          <div className="overflow-x-auto border rounded-2xl bg-card">
            <table className="w-full min-w-[950px] table-fixed text-sm">
              <thead className="text-xs text-muted-foreground uppercase tracking-wider border-b bg-secondary/30">
                <tr>
                  <th className="py-3 px-3 w-[5%] text-center font-semibold whitespace-nowrap">
                    Id
                  </th>
                  <th className="py-3 px-3 w-[14%] text-left font-semibold">Username</th>
                  <th className="py-3 px-3 w-[15%] text-left font-semibold">Jenis Pengeluaran</th>
                  <th className="py-3 px-3 w-[20%] text-left font-semibold">Keterangan</th>
                  <th className="py-3 px-3 w-[11%] text-left font-semibold whitespace-nowrap">
                    Tanggal
                  </th>
                  <th className="py-3 px-3 w-[11%] text-center font-semibold whitespace-nowrap">
                    Nominal
                  </th>
                  <th className="py-3 px-3 w-[10%] text-center font-semibold whitespace-nowrap">
                    Bukti Pembayaran
                  </th>
                  <th className="py-3 px-3 w-[7%] text-center font-semibold whitespace-nowrap">
                    Status
                  </th>
                  <th className="py-3 px-3 w-[7%] text-center font-semibold whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {myItems.map((it, idx) => (
                  <tr key={it.id} className="hover:bg-secondary/30 transition-colors">
                    <td className="py-3 px-3 text-center text-xs font-mono text-muted-foreground align-middle whitespace-nowrap">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3 text-left align-middle">
                      <p
                        className="font-semibold text-foreground leading-tight text-xs truncate"
                        title={it.requester?.nama ?? "—"}
                      >
                        {it.requester?.nama ?? "—"}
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
                        onClick={() => setSelectedExpense(it)}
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
                        className="h-7 text-[10px] px-2 rounded-lg text-primary hover:bg-primary/10"
                        onClick={() => setEditExpense(it)}
                        title="Edit Pengeluaran"
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
                {myItems.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-xs text-muted-foreground">
                      Belum ada pengeluaran dibuat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <NewExpenseDialog open={openNew} onOpenChange={setOpenNew} />
      <ExpenseDetailDialog
        expense={selectedExpense}
        open={selectedExpense !== null}
        onOpenChange={(v) => {
          if (!v) setSelectedExpense(null);
        }}
      />
      <EditExpenseDialog
        expense={editExpense}
        open={editExpense !== null}
        onOpenChange={(v) => {
          if (!v) setEditExpense(null);
        }}
        onSuccess={reload}
      />
    </div>
  );
}

/* ====================================================================
   ADMIN — Persetujuan Pengeluaran
   ==================================================================== */
export function AdminExpenseApprovalSection() {
  const { items, loading, reload } = useExpenseRequests();
  const { user } = useAuth();
  const [selectedExpense, setSelectedExpense] = useState<ExpenseRequest | null>(null);
  const [rejectFor, setRejectFor] = useState<ExpenseRequest | null>(null);
  const [reason, setReason] = useState("");
  const [tab, setTab] = useState<"pending" | "approved" | "rejected" | "all">("all");
  const [busy, setBusy] = useState(false);

  const pending = items.filter((i) => i.status === "pending");
  const approved = items.filter((i) => i.status === "approved");
  const rejected = items.filter((i) => i.status === "rejected");

  const approve = async (it: ExpenseRequest) => {
    setBusy(true);
    const { error } = await supabase
      .from("expense_requests")
      .update({
        status: "approved",
        approved_by: user?.id,
        approved_at: new Date().toISOString(),
      })
      .eq("id", it.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Pengeluaran disetujui & masuk kas");
    void reload();
  };

  const reject = async () => {
    if (!rejectFor) return;
    if (!reason.trim()) {
      toast.error("Alasan penolakan wajib diisi");
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("expense_requests")
      .update({
        status: "rejected",
        approved_by: user?.id,
        approved_at: new Date().toISOString(),
        rejection_reason: reason.trim(),
      })
      .eq("id", rejectFor.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Pengajuan ditolak");
    setRejectFor(null);
    setReason("");
    void reload();
  };

  const activeList = useMemo(() => {
    if (tab === "pending") return pending;
    if (tab === "approved") return approved;
    if (tab === "rejected") return rejected;
    return items;
  }, [tab, items, pending, approved, rejected]);

  return (
    <div className="space-y-5">
      {/* Stat Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 rounded-2xl border bg-card relative overflow-hidden group hover:shadow-md transition-all">
          <div className="flex justify-between items-start">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Clock className="size-3.5 text-amber-500" />
                Menunggu Persetujuan
              </span>
              <h3 className="text-3xl font-extrabold tracking-tight mt-1 text-amber-600 dark:text-amber-400">
                {pending.length}
              </h3>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock className="size-5" />
            </div>
          </div>
        </Card>

        <Card className="p-5 rounded-2xl border bg-card relative overflow-hidden group hover:shadow-md transition-all">
          <div className="flex justify-between items-start">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-500" />
                Disetujui
              </span>
              <h3 className="text-3xl font-extrabold tracking-tight mt-1 text-emerald-600 dark:text-emerald-400">
                {approved.length}
              </h3>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-5" />
            </div>
          </div>
        </Card>

        <Card className="p-5 rounded-2xl border bg-card relative overflow-hidden group hover:shadow-md transition-all">
          <div className="flex justify-between items-start">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <X className="size-3.5 text-rose-500" />
                Ditolak
              </span>
              <h3 className="text-3xl font-extrabold tracking-tight mt-1 text-rose-600 dark:text-rose-400">
                {rejected.length}
              </h3>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <X className="size-5" />
            </div>
          </div>
        </Card>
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
                <th className="py-3.5 px-3 w-[14%] text-left font-semibold">Jenis Pengeluaran</th>
                <th className="py-3.5 px-3 w-[18%] text-left font-semibold">Keterangan</th>
                <th className="py-3.5 px-3 w-[11%] text-left font-semibold whitespace-nowrap">
                  Tanggal
                </th>
                <th className="py-3.5 px-3 w-[11%] text-center font-semibold whitespace-nowrap">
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
                    Memuat data pengeluaran...
                  </td>
                </tr>
              ) : activeList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10">
                    <Receipt className="size-8 text-muted-foreground/60 mx-auto mb-2" />
                    <p className="text-sm font-semibold">Tidak ada data pengeluaran</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Belum ada data pengajuan pengeluaran.
                    </p>
                  </td>
                </tr>
              ) : (
                activeList.map((it, idx) => {
                  const isPending = it.status === "pending";
                  const isApproved = it.status === "approved";
                  const isRejected = it.status === "rejected";

                  return (
                    <tr key={it.id} className="hover:bg-muted/40 transition-colors">
                      <td className="py-3.5 px-3 text-center text-xs font-mono text-muted-foreground align-middle whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-3 text-xs text-foreground font-medium align-middle whitespace-nowrap truncate">
                        {it.requester?.nama || "Bendahara RT"}
                      </td>
                      <td className="py-3.5 px-3 text-xs align-middle">
                        <Badge variant="secondary" className="rounded-md text-[10px]">
                          {it.category || "Operasional"}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-muted-foreground align-middle">
                        <p className="line-clamp-2 leading-relaxed break-words">
                          {it.title || it.description || "-"}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-left text-xs text-muted-foreground whitespace-nowrap align-middle">
                        {it.created_at ? formatDDMMYYYY(it.created_at.split("T")[0]) : "-"}
                      </td>
                      <td className="py-3.5 px-3 text-center font-bold text-xs text-destructive whitespace-nowrap align-middle">
                        - {rupiah(Number(it.amount))}
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-xl h-8 text-xs px-2"
                          onClick={() => setSelectedExpense(it)}
                          title="Lihat Bukti"
                        >
                          <Eye className="size-3.5 mr-1" /> Lihat Bukti
                        </Button>
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                        {isPending ? (
                          <Badge
                            variant="outline"
                            className="rounded-md text-[10px] uppercase font-bold bg-amber-500/10 text-amber-600 border-amber-200 dark:text-amber-400"
                          >
                            Pengajuan
                          </Badge>
                        ) : isApproved ? (
                          <Badge
                            variant="outline"
                            className="rounded-md text-[10px] uppercase font-bold bg-emerald-500/10 text-emerald-600 border-emerald-200 dark:text-emerald-400"
                          >
                            Disetujui
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="rounded-md text-[10px] uppercase font-bold bg-rose-500/10 text-rose-600 border-rose-200 dark:text-rose-400"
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
                              disabled={busy}
                              onClick={() => approve(it)}
                              title="Setujui Pengeluaran"
                            >
                              <CheckCircle2 className="size-3 mr-1" />
                              Setujui
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-lg h-7 text-[10px] border-rose-200 text-rose-600 hover:bg-rose-50 px-2"
                              disabled={busy}
                              onClick={() => setRejectFor(it)}
                              title="Tolak Pengeluaran"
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
      </Card>

      <Dialog open={!!rejectFor} onOpenChange={(o) => !o && setRejectFor(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Tolak Pengajuan</DialogTitle>
            <DialogDescription>
              Berikan alasan penolakan agar Bendahara dapat menindaklanjuti.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            className="rounded-xl"
          />
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setRejectFor(null)}>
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

      <ExpenseDetailDialog
        expense={selectedExpense}
        open={selectedExpense !== null}
        onOpenChange={(v) => {
          if (!v) setSelectedExpense(null);
        }}
      />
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
export function ExpenseDetailDialog({
  expense,
  open,
  onOpenChange,
}: {
  expense: ExpenseRequest | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !expense?.receipt_url) {
      setSignedUrl(null);
      return;
    }
    const loadReceipt = async () => {
      if (expense.receipt_url) {
        const url = await signReceipt(expense.receipt_url);
        setSignedUrl(url);
      }
    };
    void loadReceipt();
  }, [open, expense]);

  if (!expense) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-lg">
        <DialogHeader>
          <DialogTitle>Detail Pengajuan Pengeluaran</DialogTitle>
          <DialogDescription>
            Detail informasi pengajuan dana yang diajukan oleh Bendahara.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2">
          {/* Status and Amount Card */}
          <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/50 border">
            <div>
              <p className="text-xs text-muted-foreground uppercase font-semibold">
                Nominal Pengajuan
              </p>
              <p className="text-2xl font-extrabold text-destructive mt-1">
                - {rupiah(Number(expense.amount))}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground uppercase font-semibold mb-1">Status</p>
              <StatusBadge status={expense.status} />
            </div>
          </div>

          {/* Grid Info */}
          <div className="grid grid-cols-2 gap-4 text-sm border rounded-xl p-4 bg-card">
            <div>
              <p className="text-xs text-muted-foreground">Jenis Pengeluaran</p>
              <div className="mt-1">
                <Badge variant="secondary" className="rounded-md text-[10px]">
                  {expense.category}
                </Badge>
              </div>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Diajukan Oleh</p>
              <p className="font-medium text-foreground mt-0.5">
                {expense.requester?.nama ?? "—"}
                {expense.requester?.blok_rumah ? ` (${expense.requester.blok_rumah})` : ""}
              </p>
            </div>
            <div className="col-span-2">
              <p className="text-xs text-muted-foreground">Tanggal Pengajuan</p>
              <p className="font-medium text-foreground mt-0.5">
                {new Date(expense.created_at).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
            </div>
          </div>

          {/* Description */}
          <div className="border rounded-xl p-4 bg-card text-sm">
            <p className="text-xs text-muted-foreground">Deskripsi / Keterangan</p>
            <p className="text-foreground mt-1 whitespace-pre-line leading-relaxed">
              {expense.description || "Tidak ada deskripsi tambahan."}
            </p>
          </div>

          {/* Approval Details */}
          {expense.status !== "pending" && (
            <div className="border rounded-xl p-4 bg-card text-sm space-y-2">
              <p className="text-xs text-muted-foreground">
                {expense.status === "approved" ? "Detail Persetujuan" : "Detail Penolakan"}
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-muted-foreground">Diproses Oleh</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {expense.approver?.nama ?? "Admin RT"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Tanggal Proses</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {expense.approved_at
                      ? new Date(expense.approved_at).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })
                      : "—"}
                  </p>
                </div>
              </div>
              {expense.status === "rejected" && expense.rejection_reason && (
                <div className="mt-2 p-2.5 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive">
                  <span className="font-bold">Alasan Penolakan:</span> {expense.rejection_reason}
                </div>
              )}
            </div>
          )}

          {/* Receipt/Proof of Payment */}
          <div className="border rounded-xl p-4 bg-card text-sm">
            <p className="text-xs text-muted-foreground mb-2">Lampiran Bukti Pengeluaran</p>
            {expense.receipt_url ? (
              signedUrl ? (
                /\.(pdf)$/i.test(expense.receipt_url) ? (
                  <a
                    href={signedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline bg-primary/5 px-3 py-2 rounded-lg border border-primary/20"
                  >
                    <FileText className="size-4" /> Buka lampiran PDF
                  </a>
                ) : (
                  <div className="relative group max-h-48 overflow-hidden rounded-lg border bg-secondary/30 flex items-center justify-center">
                    <img
                      src={signedUrl}
                      alt="Bukti Pengeluaran"
                      className="object-contain max-h-48 w-full"
                    />
                    <a
                      href={signedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-semibold transition-opacity duration-200"
                    >
                      <Eye className="size-4 mr-1" /> Lihat Ukuran Penuh
                    </a>
                  </div>
                )
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground py-2">
                  <Loader2 className="size-3.5 animate-spin" /> Memuat bukti...
                </div>
              )
            ) : (
              <p className="text-xs text-muted-foreground italic">Tidak ada lampiran bukti.</p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            className="rounded-xl w-full sm:w-auto"
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ====================================================================
   Bendahara — Submit Dialog
   ==================================================================== */
const KATEGORI_PENGELUARAN = ["Operasional", "Kebersihan", "Keamanan", "Lain-lain"];

function NewExpenseDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { user, profile } = useAuth();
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
    setCategory("Operasional");
    setAmount("");
    setDescription("");
    setFile(null);
  };

  const amountNum = parseRibuan(amount);
  const exceedsSaldo = saldoKas !== null && amountNum > 0 && amountNum > saldoKas;

  const submit = async () => {
    if (!user) return;
    const numAmount = parseRibuan(amount);
    if (!numAmount || numAmount <= 0) {
      toast.error("Nominal wajib diisi dan harus lebih dari 0");
      return;
    }
    if (!file) {
      toast.error("Bukti pembayaran / lampiran wajib diunggah");
      return;
    }
    if (saldoKas !== null && numAmount > saldoKas) {
      toast.error("Nominal melebihi Saldo Kas RT 008/001", {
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
        title: category,
        description: description.trim() || null,
        category,
        amount: numAmount,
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
      <DialogContent className="rounded-2xl max-w-lg">
        <DialogHeader>
          <DialogTitle>Buat Pengeluaran Baru</DialogTitle>
          <DialogDescription>
            Pengajuan akan ditinjau Ketua RT 008/001. Saldo kas hanya berkurang setelah pengeluaran
            disetujui.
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
            <Label className="font-semibold text-xs text-foreground">Username / Pengaju</Label>
            <Input
              value={profile?.nama ?? user?.email ?? "Bendahara"}
              disabled
              className="mt-1 rounded-xl bg-muted/60 font-medium"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="font-semibold text-xs text-foreground">Jenis Pengeluaran</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full h-10 rounded-xl border border-input bg-background px-3 text-sm font-medium"
              >
                {KATEGORI_PENGELUARAN.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label className="font-semibold text-xs text-foreground">
                Nominal Pengeluaran (Rp)
              </Label>
              <Input
                type="text"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(formatRibuan(e.target.value))}
                className={`mt-1.5 rounded-xl ${exceedsSaldo ? "border-destructive focus-visible:ring-destructive" : ""}`}
              />
              {exceedsSaldo && (
                <p className="text-[11px] text-destructive mt-1">Melebihi Saldo Kas RT 008/001</p>
              )}
            </div>
          </div>
          <div>
            <Label className="font-semibold text-xs text-foreground">Keterangan (opsional)</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="mt-1.5 rounded-xl"
            />
          </div>
          <div>
            <Label className="font-semibold text-xs text-foreground">
              Bukti Pembayaran / Nota (Wajib)
            </Label>
            <label className="mt-1.5 flex items-center gap-2 rounded-xl border border-dashed border-input px-3 py-2.5 text-sm cursor-pointer hover:bg-secondary/50 transition-colors">
              <Upload className="size-4 text-muted-foreground" />
              <span className="text-muted-foreground truncate">
                {file ? file.name : "Pilih foto bukti / PDF nota pembayaran"}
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
            disabled={busy || parseRibuan(amount) <= 0 || exceedsSaldo || !file}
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
                Buat Pengeluaran
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditExpenseDialog({
  expense,
  open,
  onOpenChange,
  onSuccess,
}: {
  expense: ExpenseRequest | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSuccess?: () => void;
}) {
  const { user } = useAuth();
  const [category, setCategory] = useState("Operasional");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [saldoKas, setSaldoKas] = useState<number | null>(null);

  useEffect(() => {
    if (!open || !expense) return;
    setCategory(expense.category || "Operasional");
    setAmount(formatRibuan(expense.amount));
    setDescription(expense.description || "");
    setFile(null);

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
  }, [open, expense]);

  if (!expense) return null;

  const numAmount = parseRibuan(amount);
  const availableSaldo =
    saldoKas !== null
      ? expense.status === "approved"
        ? saldoKas + Number(expense.amount)
        : saldoKas
      : null;
  const exceedsSaldo = availableSaldo !== null && numAmount > 0 && numAmount > availableSaldo;

  const submit = async () => {
    if (!user || !expense) return;
    if (!numAmount || numAmount <= 0) {
      toast.error("Nominal wajib diisi dan harus lebih dari 0");
      return;
    }
    if (availableSaldo !== null && numAmount > availableSaldo) {
      toast.error("Nominal melebihi Saldo Kas RT 008/001", {
        description: `Saldo tersedia: ${rupiah(availableSaldo)}`,
      });
      return;
    }

    setBusy(true);
    try {
      let receiptPath = expense.receipt_url;
      if (file) {
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
        const path = `${user.id}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("expense-receipts")
          .upload(path, file, { upsert: false, contentType: file.type });
        if (upErr) throw upErr;
        receiptPath = path;
      }

      const { error } = await supabase
        .from("expense_requests")
        .update({
          title: category,
          category,
          amount: numAmount,
          description: description.trim() || null,
          receipt_url: receiptPath,
        })
        .eq("id", expense.id);

      if (error) throw error;

      if (expense.finance_transaction_id) {
        await supabase
          .from("finance_transactions")
          .update({
            kategori: category,
            nominal: numAmount,
            deskripsi: description.trim() || category,
          })
          .eq("id", expense.finance_transaction_id);
      }

      toast.success("Pengeluaran berhasil diperbarui");
      onSuccess?.();
      onOpenChange(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Gagal memperbarui pengeluaran";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Pengeluaran</DialogTitle>
          <DialogDescription>Ubah detail pengajuan pengeluaran.</DialogDescription>
        </DialogHeader>
        {availableSaldo !== null && (
          <div
            className={`rounded-xl p-3 text-sm ${exceedsSaldo ? "bg-destructive/10 border border-destructive/20 text-destructive" : "bg-secondary"}`}
          >
            <span className="font-semibold">Saldo kas tersedia:</span> {rupiah(availableSaldo)}
          </div>
        )}
        <div className="space-y-3">
          <div>
            <Label className="font-semibold text-xs text-foreground">Username / Pengaju</Label>
            <Input
              value={expense.requester?.nama ?? "Bendahara"}
              disabled
              className="mt-1 rounded-xl bg-muted/60 font-medium"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="font-semibold text-xs text-foreground">Jenis Pengeluaran</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full h-10 rounded-xl border border-input bg-background px-3 text-sm font-medium"
              >
                {KATEGORI_PENGELUARAN.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label className="font-semibold text-xs text-foreground">
                Nominal Pengeluaran (Rp)
              </Label>
              <Input
                type="text"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(formatRibuan(e.target.value))}
                className={`mt-1.5 rounded-xl ${exceedsSaldo ? "border-destructive focus-visible:ring-destructive" : ""}`}
              />
              {exceedsSaldo && (
                <p className="text-[11px] text-destructive mt-1">Melebihi Saldo Kas RT 008/001</p>
              )}
            </div>
          </div>
          <div>
            <Label className="font-semibold text-xs text-foreground">Keterangan (opsional)</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="mt-1.5 rounded-xl"
            />
          </div>
          <div>
            <Label className="font-semibold text-xs text-foreground">Bukti Pembayaran / Nota</Label>
            <label className="mt-1.5 flex items-center gap-2 rounded-xl border border-dashed border-input px-3 py-2.5 text-sm cursor-pointer hover:bg-secondary/50 transition-colors">
              <Upload className="size-4 text-muted-foreground" />
              <span className="text-muted-foreground truncate">
                {file
                  ? file.name
                  : expense.receipt_url
                    ? "Ganti foto bukti / PDF nota"
                    : "Pilih foto bukti / PDF nota pembayaran"}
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
            disabled={busy || parseRibuan(amount) <= 0 || exceedsSaldo}
            onClick={submit}
          >
            {busy ? (
              <>
                <Loader2 className="size-3.5 animate-spin mr-1.5" />
                Menyimpan...
              </>
            ) : (
              "Simpan Perubahan"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
