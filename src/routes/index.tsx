import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Wallet,
  Megaphone,
  ShieldCheck,
  TrendingUp,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  BarChart3,
  Bell,
  Receipt,
  Smartphone,
  Lock,
} from "lucide-react";
import heroImg from "@/assets/hero-community.jpg";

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

function Nav() {
  return (
    <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/70 border-b border-border/60">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-primary flex items-center justify-center shadow-elevated">
            <span className="text-primary-foreground font-bold">W</span>
          </div>
          <span className="font-bold tracking-tight text-lg">WargaConnect</span>
        </Link>
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-muted-foreground">
          <a href="#fitur" className="hover:text-foreground transition">
            Fitur
          </a>
          <a href="#preview" className="hover:text-foreground transition">
            Tampilan
          </a>
          <a href="#manfaat" className="hover:text-foreground transition">
            Manfaat
          </a>
          <a href="#faq" className="hover:text-foreground transition">
            FAQ
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <Button variant="ghost" asChild size="sm">
            <Link to="/login">Masuk Aplikasi</Link>
          </Button>
          <Button asChild size="sm" className="rounded-full">
            <Link to="/register">Daftar Warga</Link>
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
          <Sparkles className="size-3.5 mr-1.5" /> Aplikasi internal warga RT
        </Badge>
        <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight text-balance leading-[1.05]">
          Semua kebutuhan warga
          <br />
          dalam satu <span className="text-primary">aplikasi modern</span>.
        </h1>
        <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto text-pretty">
          Tagihan, pengumuman, laporan kas, dan aktivitas lingkungan kini lebih transparan dan mudah
          diakses — kapan saja, dari ponsel Anda.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg" className="rounded-full h-12 px-7 shadow-elevated">
            <Link to="/login">
              Masuk ke WargaConnect <ArrowRight className="ml-1.5 size-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="rounded-full h-12 px-7">
            <Link to="/register">Daftar sebagai Warga</Link>
          </Button>
        </div>
        <div className="mt-6 flex items-center justify-center gap-6 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-success" /> Aman & terenkripsi
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-success" /> Mobile-first & PWA ready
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
    icon: Receipt,
    title: "Tagihan Digital",
    desc: "Lihat tagihan iuran bulanan dan bayar langsung dari aplikasi.",
  },
  {
    icon: Wallet,
    title: "Kas Transparan",
    desc: "Pemasukan dan pengeluaran kas RT bisa dipantau seluruh warga.",
  },
  {
    icon: Megaphone,
    title: "Pengumuman",
    desc: "Informasi kerja bakti, rapat, dan kegiatan langsung ke ponsel.",
  },
  {
    icon: BarChart3,
    title: "Analitik Real-time",
    desc: "Statistik kas, partisipasi, dan tren keuangan setiap saat.",
  },
  {
    icon: Bell,
    title: "Notifikasi Otomatis",
    desc: "Reminder pembayaran dan pengumuman penting tanpa terlewat.",
  },
  {
    icon: ShieldCheck,
    title: "Verifikasi Aman",
    desc: "Bukti pembayaran diverifikasi pengurus dengan satu sentuhan.",
  },
];

function Features() {
  return (
    <section id="fitur" className="max-w-6xl mx-auto px-6 py-24">
      <div className="text-center max-w-2xl mx-auto mb-14">
        <Badge variant="secondary" className="mb-4 rounded-full">
          Fitur
        </Badge>
        <h2 className="text-4xl font-bold tracking-tight text-balance">
          Semua aktivitas warga, terhubung rapi
        </h2>
        <p className="mt-3 text-muted-foreground">
          Dirancang khusus untuk satu lingkungan RT agar lebih dekat, transparan, dan modern.
        </p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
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
    </section>
  );
}

function Preview() {
  return (
    <section id="preview" className="bg-secondary/40 py-24 border-y border-border">
      <div className="max-w-6xl mx-auto px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <Badge variant="secondary" className="mb-4 rounded-full">
            Tampilan Aplikasi
          </Badge>
          <h2 className="text-4xl font-bold tracking-tight">Bersih, modern, dan ramah dipakai</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          <Card className="p-6 rounded-3xl shadow-card">
            <Smartphone className="size-6 text-primary mb-3" />
            <h3 className="font-semibold">Aplikasi Warga</h3>
            <p className="text-sm text-muted-foreground mt-2">
              Akses tagihan, pengumuman, dan kas dari ponsel kapan saja.
            </p>
            <div className="mt-5 p-4 rounded-2xl bg-background border">
              <p className="text-xs text-muted-foreground">Saldo Kas RT</p>
              <p className="text-2xl font-bold mt-1">Rp 42.750.000</p>
              <div className="mt-3 flex gap-1.5 h-12 items-end">
                {[40, 60, 45, 80, 55, 90, 70].map((h, i) => (
                  <div
                    key={i}
                    className="flex-1 bg-primary/20 rounded-sm"
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </div>
          </Card>
          <Card className="p-6 rounded-3xl shadow-card">
            <ShieldCheck className="size-6 text-success mb-3" />
            <h3 className="font-semibold">Verifikasi Pembayaran</h3>
            <p className="text-sm text-muted-foreground mt-2">
              Bendahara memverifikasi bukti transfer dengan satu klik.
            </p>
            <div className="mt-5 space-y-2">
              {[
                { n: "Bpk. Bambang", s: "Lunas", c: "success" },
                { n: "Ibu Dian", s: "Pending", c: "warning" },
                { n: "Bpk. Joko", s: "Belum Bayar", c: "destructive" },
              ].map((r) => (
                <div
                  key={r.n}
                  className="flex items-center justify-between p-3 rounded-xl bg-secondary/50 text-sm"
                >
                  <span className="font-medium">{r.n}</span>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md ${r.c === "success" ? "bg-success/10 text-success" : r.c === "warning" ? "bg-warning/15 text-warning-foreground" : "bg-destructive/10 text-destructive"}`}
                  >
                    {r.s}
                  </span>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-6 rounded-3xl shadow-card">
            <TrendingUp className="size-6 text-info mb-3" />
            <h3 className="font-semibold">Analitik Komunitas</h3>
            <p className="text-sm text-muted-foreground mt-2">
              Lihat partisipasi warga dan kesehatan keuangan setiap saat.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-background border">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Iuran</p>
                <p className="text-xl font-bold mt-1">84%</p>
              </div>
              <div className="p-3 rounded-xl bg-background border">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                  Warga Aktif
                </p>
                <p className="text-xl font-bold mt-1">142</p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}

const benefits = [
  {
    icon: Wallet,
    title: "Kas RT lebih transparan",
    desc: "Setiap pemasukan dan pengeluaran tercatat dan terbuka untuk warga.",
  },
  {
    icon: Lock,
    title: "Aman & terpercaya",
    desc: "Akses diatur per peran — Admin RT dan Warga punya tampilan masing-masing.",
  },
  {
    icon: TrendingUp,
    title: "Partisipasi warga meningkat",
    desc: "Reminder otomatis membantu kepatuhan iuran tanpa harus ditagih manual.",
  },
];

function Benefits() {
  return (
    <section id="manfaat" className="max-w-6xl mx-auto px-6 py-24">
      <div className="grid md:grid-cols-2 gap-12 items-center">
        <div>
          <Badge variant="secondary" className="mb-4 rounded-full">
            Manfaat
          </Badge>
          <h2 className="text-4xl font-bold tracking-tight text-balance">
            Lebih tenang untuk pengurus, lebih percaya untuk warga.
          </h2>
          <p className="mt-4 text-muted-foreground">
            WargaConnect menggantikan grup chat yang berantakan dan buku kas manual dengan satu
            aplikasi yang rapi dan modern.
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
    </section>
  );
}

const faqs = [
  {
    q: "Apakah aplikasi ini untuk satu RT saja?",
    a: "Ya, WargaConnect dirancang khusus sebagai aplikasi internal untuk satu lingkungan RT atau komunitas.",
  },
  {
    q: "Apa saja yang bisa dilihat warga?",
    a: "Warga dapat melihat tagihan, riwayat pembayaran, pengumuman, kegiatan, dan laporan kas RT secara transparan.",
  },
  {
    q: "Apakah pengurus punya tampilan berbeda?",
    a: "Ya. Admin RT memiliki dashboard analitik, manajemen warga, dan verifikasi pembayaran tersendiri.",
  },
  {
    q: "Apakah bisa dipakai di ponsel?",
    a: "Tentu. Tampilan dirancang mobile-first dan dapat dipasang sebagai aplikasi (PWA).",
  },
];

function Faq() {
  return (
    <section id="faq" className="max-w-3xl mx-auto px-6 py-24">
      <div className="text-center mb-10">
        <Badge variant="secondary" className="mb-4 rounded-full">
          FAQ
        </Badge>
        <h2 className="text-4xl font-bold tracking-tight">Pertanyaan yang sering ditanyakan</h2>
      </div>
      <div className="space-y-3">
        {faqs.map((f) => (
          <Card key={f.q} className="p-5 rounded-2xl">
            <h3 className="font-semibold">{f.q}</h3>
            <p className="text-sm text-muted-foreground mt-1.5">{f.a}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section className="max-w-6xl mx-auto px-6 pb-24">
      <div className="rounded-[2rem] bg-primary text-primary-foreground p-12 md:p-16 text-center relative overflow-hidden shadow-glow">
        <div className="absolute -top-20 -right-20 size-72 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-20 -left-20 size-72 rounded-full bg-white/10 blur-3xl" />
        <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight relative">
          Platform komunitas RT modern untuk lingkungan Anda.
        </h2>
        <p className="mt-4 text-primary-foreground/80 max-w-xl mx-auto relative">
          Kelola administrasi warga, keuangan, dan komunikasi RT dalam satu aplikasi terintegrasi
          yang rapi, transparan, dan mudah dipakai.
        </p>
        <div className="mt-8 flex justify-center gap-3 relative">
          <Button
            asChild
            size="lg"
            variant="secondary"
            className="rounded-full h-12 px-7 shadow-lg"
          >
            <Link to="/login">Masuk ke WargaConnect</Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="rounded-full h-12 px-7 bg-transparent border-white/30 text-primary-foreground hover:bg-white/10 hover:text-primary-foreground"
          >
            <Link to="/register">Daftar sebagai Warga</Link>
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
          <div className="size-8 rounded-lg bg-primary flex items-center justify-center">
            <span className="text-primary-foreground font-bold text-sm">W</span>
          </div>
          <span className="font-semibold">WargaConnect</span>
          <span className="text-xs text-muted-foreground ml-2">© 2026</span>
        </div>
        <p className="text-xs text-muted-foreground">Dibuat untuk komunitas Indonesia.</p>
      </div>
    </footer>
  );
}

function Landing() {
  return (
    <div>
      <Nav />
      <main>
        <Hero />
        <Features />
        <Preview />
        <Benefits />
        <Faq />
        <CTA />
      </main>
      <Footer />
    </div>
  );
}
