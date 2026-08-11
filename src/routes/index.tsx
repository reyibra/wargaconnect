import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  Wallet,
  Megaphone,
  ShieldCheck,
  TrendingUp,
  Sparkles,
  CheckCircle2,
  BarChart3,
  Bell,
  Receipt,
  Lock,
  Users,
  FileCheck,
  Home,
  HeartHandshake,
  Image as ImageIcon,
  ExternalLink,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import heroImg from "@/assets/hero-community.jpg";
import kerjabaktiImg from "@/assets/kerjabakti.jpeg";
import musyawarahImg from "@/assets/musyawarah.jpeg";
import posyanduImg from "@/assets/posyandu.jpeg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "WargaConnect — Aplikasi Modern untuk Warga RT" },
      {
        name: "description",
        content:
          "Tagihan, pengumuman, laporan kas, dan aktivitas lingkungan kini lebih transparan dan mudah diakses dari satu aplikasi modern.",
      },
      { property: "og:title", content: "WargaConnect — Semua kebutuhan warga dalam satu aplikasi" },
      {
        property: "og:description",
        content: "Aplikasi internal warga RT yang modern, transparan, dan mudah dipakai.",
      },
    ],
  }),
  component: Landing,
});

function Nav({
  activeTab,
  onTabChange,
  tabsRef,
}: {
  activeTab: string;
  onTabChange: (tab: string) => void;
  tabsRef: React.RefObject<HTMLDivElement | null>;
}) {
  const handleNav = (tab: string) => {
    onTabChange(tab);
    tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const navItems = [
    { id: "beranda", label: "Beranda" },
    { id: "profil", label: "Profil" },
    { id: "layanan", label: "Layanan" },
  ];

  return (
    <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/70 border-b border-border/60">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <img
            src="/apple-touch-icon.png"
            alt="WargaConnect"
            className="size-8 rounded-full object-cover shrink-0 shadow-sm"
          />
          <span className="font-bold tracking-tight text-lg">WargaConnect</span>
        </Link>
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-muted-foreground">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className={`hover:text-foreground transition ${
                activeTab === item.id ? "text-foreground font-semibold" : ""
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild size="sm" className="rounded-full">
            <Link to="/login">Masuk Akun</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 -z-10">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[800px] rounded-full bg-primary/10 blur-3xl" />
      </div>
      <div className="max-w-6xl mx-auto px-6 pt-20 pb-24 text-center">
        <Badge
          variant="secondary"
          className="rounded-full px-4 py-1.5 mb-6 bg-accent text-accent-foreground border-0"
        >
          <Sparkles className="size-3.5 mr-1.5" /> Aplikasi internal warga RT 008/001
        </Badge>
        <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight text-balance leading-[1.05]">
          Semua kebutuhan warga
          <br />
          dalam satu <span className="text-primary">website modern</span>.
        </h1>
        <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto text-pretty">
          Pembayaran iuran, transparansi kas RT, pengumuman resmi, layanan surat pengantar, dan
          pengaduan warga terkelola rapi dalam satu sistem.
        </p>

        <div className="mt-6 flex items-center justify-center gap-6 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-success" /> Aman & terenkripsi
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-success" /> Cepat & responsif
          </span>
        </div>

        <div className="mt-16 relative">
          <div className="absolute inset-x-10 -top-6 h-24 bg-primary/20 blur-3xl rounded-full" />
          <div className="relative rounded-3xl overflow-hidden border border-border shadow-glow">
            <img
              src={heroImg}
              alt="Lingkungan perumahan modern"
              width={1536}
              height={1024}
              className="w-full h-auto"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

const features = [
  {
    icon: Users,
    title: "Administrasi Kependudukan",
    desc: "Pengantar pembuatan KTP-el, Kartu Keluarga (KK), Kartu Identitas Anak (KIA), serta pendaftaran warga baru atau pindahan.",
  },
  {
    icon: FileCheck,
    title: "Pencatatan Sipil",
    desc: "Pengantar untuk penerbitan Akta Kelahiran, Akta Kematian, Akta Pernikahan, dan Akta Perceraian.",
  },
  {
    icon: Home,
    title: "Keterangan Domisili",
    desc: "Surat keterangan tempat tinggal untuk urusan perbankan, lamaran kerja, atau pembukaan usaha lokal.",
  },
  {
    icon: HeartHandshake,
    title: "Surat Keterangan Tidak Mampu (SKTM)",
    desc: "Dokumen awal untuk mengajukan bantuan sosial, beasiswa pendidikan, atau jaminan kesehatan gratis.",
  },
];

/* Features data is now rendered inside LayananTab */

/* Preview data is now rendered inside ProfilTab */

const benefits = [
  {
    icon: Wallet,
    title: "Transparansi Kas RT",
    desc: "Setiap laporan pemasukan dan pengeluaran kas RT dicatat oleh Bendahara dan terbuka transparan untuk seluruh warga.",
  },
  {
    icon: ShieldCheck,
    title: "Sistem Keamanan Berbasis Peran",
    desc: "Akses diatur ketat sesuai peran (Warga, Admin RT, Bendahara, Superadmin) dengan verifikasi akun oleh pengurus.",
  },
  {
    icon: Receipt,
    title: "Verifikasi Iuran & Pembayaran",
    desc: "Kemudahan unggah bukti transfer iuran warga, pelacakan status tagihan real-time, serta konfirmasi lunas instan.",
  },
];

/* Benefits data is now rendered inside BerandaTab */

function CTA() {
  return (
    <section className="max-w-6xl mx-auto px-6 pb-24">
      <div className="rounded-[2rem] bg-primary text-primary-foreground p-12 md:p-16 text-center relative overflow-hidden shadow-glow">
        <div className="absolute -top-20 -right-20 size-72 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-20 -left-20 size-72 rounded-full bg-white/10 blur-3xl" />
        <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight relative">
          Platform website RT modern untuk lingkungan Anda.
        </h2>
        <p className="mt-4 text-primary-foreground/80 max-w-xl mx-auto relative">
          Kemudahan pengajuan surat pengantar, verifikasi iuran transparan, dan penanganan pengaduan
          warga dalam satu website resmi RT 008/001.
        </p>
        <div className="mt-8 flex justify-center gap-3 relative">
          <Button
            asChild
            size="lg"
            variant="secondary"
            className="rounded-full h-12 px-7 shadow-lg"
          >
            <Link to="/login">Masuk Akun</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/apple-touch-icon.png"
            alt="WargaConnect"
            className="size-7 rounded-full object-cover shrink-0"
          />
          <span className="font-semibold">WargaConnect</span>
          <span className="text-xs text-muted-foreground ml-2">© 2026</span>
        </div>
        <p className="text-xs text-muted-foreground">Dibuat untuk RT 008/001.</p>
      </div>
    </footer>
  );
}

function Landing() {
  const [activeTab, setActiveTab] = useState("beranda");
  const tabsRef = useRef<HTMLDivElement>(null);

  const handleTabChange = useCallback((tab: string) => {
    setActiveTab(tab);
  }, []);

  return (
    <div>
      <Nav activeTab={activeTab} onTabChange={handleTabChange} tabsRef={tabsRef} />
      <main>
        <Hero />

        {/* Tabbed section: BERANDA / PROFIL / LAYANAN */}
        <section
          ref={tabsRef}
          id="tabs-section"
          className="max-w-6xl mx-auto px-6 py-24 scroll-mt-20"
        >
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsContent value="beranda">
              <BerandaTab />
            </TabsContent>
            <TabsContent value="profil">
              <ProfilTab />
            </TabsContent>
            <TabsContent value="layanan">
              <LayananTab />
            </TabsContent>
          </Tabs>
        </section>

        <CTA />
      </main>
      <Footer />
    </div>
  );
}

/* ── Tab Content Components ─────────────────────────────── */

function BerandaTab() {
  return (
    <div className="grid md:grid-cols-2 gap-12 items-center">
      <div>
        <Badge variant="secondary" className="mb-4 rounded-full">
          Beranda
        </Badge>
        <h2 className="text-4xl font-bold tracking-tight text-balance">
          Lebih tenang untuk pengurus, lebih percaya untuk warga.
        </h2>
        <p className="mt-4 text-muted-foreground">
          WargaConnect menyatukan pencatatan kas RT, verifikasi iuran warga, layanan surat digital,
          dan pusat pengaduan lingkungan dalam satu portal yang terstruktur.
        </p>
      </div>
      <div className="space-y-3">
        {benefits.map((b) => (
          <Card
            key={b.title}
            className="p-5 rounded-2xl flex gap-4 items-start border hover:border-primary/30 transition"
          >
            <div className="size-10 rounded-xl bg-accent text-primary flex items-center justify-center shrink-0">
              <b.icon className="size-5" />
            </div>
            <div>
              <h3 className="font-semibold">{b.title}</h3>
              <p className="text-sm text-muted-foreground mt-1">{b.desc}</p>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

type ActivityItem = {
  id: number;
  title: string;
  desc: string;
  detail: string;
  image: string;
  sourceUrl: string;
};

function ProfilTab() {
  const [selectedActivity, setSelectedActivity] = useState<ActivityItem | null>(null);

  const activities: ActivityItem[] = [
    {
      id: 1,
      title: "Kerja Bakti & Kebersihan Lingkungan",
      desc: "Gotong royong rutin warga RT 008/001 dalam menjaga kebersihan, kerapihan, dan kenyamanan lingkungan.",
      detail:
        "Kegiatan kerja bakti dilaksanakan secara berkala oleh seluruh warga RT 008/001 untuk pembersihan saluran air, penataan lingkungan, dan perawatan fasilitas umum agar senantiasa asri dan bersih.",
      image: kerjabaktiImg,
      sourceUrl: "https://id.pinterest.com/pin/818388563532840887/",
    },
    {
      id: 2,
      title: "Musyawarah & Rembuk RT",
      desc: "Pertemuan berkala pengurus dan warga untuk penyampaian aspirasi serta koordinasi kegiatan RT 008/001.",
      detail:
        "Musyawarah RT 008/001 merupakan wadah silaturahmi terbuka antarwarga untuk pembahasan program lingkungan, transparansi keuangan kas, serta penampungan aspirasi dan masukan.",
      image: musyawarahImg,
      sourceUrl: "https://id.pinterest.com/pin/805018502155441666/",
    },
    {
      id: 3,
      title: "Posyandu & Kesehatan Keluarga",
      desc: "Pemeriksaan kesehatan rutin dan pelayanan Posyandu untuk balita, anak-anak, serta lansia di RT 008/001.",
      detail:
        "Pelayanan Posyandu warga RT 008/001 mencakup penimbangan balita, pemberian vitamin & gizi tambahan, imunisasi rutin, serta pemeriksaan kesehatan lansia secara berkala.",
      image: posyanduImg,
      sourceUrl: "https://id.pinterest.com/pin/1082975041713607867/",
    },
  ];

  return (
    <div>
      <div className="text-center max-w-2xl mx-auto mb-12">
        <Badge variant="secondary" className="mb-4 rounded-full">
          Profil
        </Badge>
        <h2 className="text-4xl font-bold tracking-tight text-balance">Ragam kegiatan Warga</h2>
        <p className="mt-3 text-muted-foreground">
          Gambaran aktivitas lingkungan dan inisiatif warga yang terdokumentasi serta terintegrasi
          dalam platform WargaConnect.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {activities.map((act) => (
          <Card
            key={act.id}
            onClick={() => setSelectedActivity(act)}
            className="p-5 rounded-3xl border border-border hover:shadow-elevated hover:-translate-y-1 transition-all duration-300 bg-card flex flex-col justify-between cursor-pointer group"
          >
            <div>
              {/* Foto Kegiatan */}
              <div className="w-full h-48 rounded-2xl overflow-hidden bg-muted border border-border/80 relative">
                <img
                  src={act.image}
                  alt={act.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>

              {/* Teks Sumber Gambar (Ukuran lebih kecil dari judul & deskripsi) */}
              <p className="mt-2 text-[10px] text-muted-foreground flex items-center gap-1">
                <span>Sumber gambar:</span>
                <a
                  href={act.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-muted-foreground hover:text-primary underline font-medium inline-flex items-center gap-0.5 transition-colors"
                >
                  Pinterest
                  <ExternalLink className="size-2.5" />
                </a>
              </p>

              {/* Detail Info Kegiatan: Judul & Deskripsi Saja */}
              <div className="mt-3">
                <h3 className="font-semibold text-base tracking-tight">{act.title}</h3>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{act.desc}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Modal Popup Detail Kegiatan: Judul, Foto, & Deskripsi Saja */}
      <Dialog open={!!selectedActivity} onOpenChange={(open) => !open && setSelectedActivity(null)}>
        <DialogContent className="rounded-3xl max-w-lg p-6 border border-border shadow-glow">
          {selectedActivity && (
            <div>
              <DialogHeader className="pb-3 border-b border-border/60">
                <DialogTitle className="text-xl font-bold tracking-tight text-left">
                  {selectedActivity.title}
                </DialogTitle>
              </DialogHeader>

              <div className="mt-4 space-y-4">
                {/* Foto Utama Kegiatan di Modal */}
                <div className="relative w-full h-56 rounded-2xl overflow-hidden bg-muted border border-border/80">
                  <img
                    src={selectedActivity.image}
                    alt={selectedActivity.title}
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* Teks Sumber Gambar (Ukuran lebih kecil dari judul & deskripsi) */}
                <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <span>Sumber gambar:</span>
                  <a
                    href={selectedActivity.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-primary underline font-medium inline-flex items-center gap-0.5 transition-colors"
                  >
                    Pinterest
                    <ExternalLink className="size-2.5" />
                  </a>
                </p>

                {/* Deskripsi Saja */}
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {selectedActivity.detail}
                </p>
              </div>

              <div className="mt-6 flex justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full px-6"
                  onClick={() => setSelectedActivity(null)}
                >
                  Tutup
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LayananTab() {
  return (
    <div>
      <div className="text-center max-w-2xl mx-auto mb-14">
        <Badge variant="secondary" className="mb-4 rounded-full">
          Layanan
        </Badge>
        <h2 className="text-4xl font-bold tracking-tight text-balance">
          Semua aktivitas warga, terhubung rapi
        </h2>
        <p className="mt-3 text-muted-foreground">
          Dirancang khusus untuk satu lingkungan RT 008/001 agar lebih dekat, transparan, dan
          modern.
        </p>
      </div>
      <div className="grid sm:grid-cols-2 gap-6 max-w-4xl mx-auto">
        {features.map((f) => (
          <Card
            key={f.title}
            className="p-6 rounded-3xl border-border hover:shadow-elevated hover:-translate-y-1 transition-all duration-300 bg-card"
          >
            <div className="size-12 rounded-2xl bg-accent text-primary flex items-center justify-center mb-4">
              <f.icon className="size-5" />
            </div>
            <h3 className="font-semibold tracking-tight">{f.title}</h3>
            <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">{f.desc}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
