import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Lock,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Users,
  WifiOff,
} from 'lucide-react';

const APP_URL = 'https://guro-helper.vercel.app';

type FeatureItem = {
  id: string;
  tabLabel: string;
  eyebrow: string;
  headline: string;
  body: string;
  bullets: string[];
  image: string;
  imageAlt: string;
};

const FEATURES: FeatureItem[] = [
  {
    id: 'class-record',
    tabLabel: 'Class Record',
    eyebrow: 'DO 015 Trimester Class Record',
    headline: 'Tamang weights at transmutation sa bawat Term.',
    body: 'Built-in ang Core (20/50/30 kasama ang Makabansa), Applied (20/60/20), at GMRC/Values Education profiles para sa Grades 1–10. Kasama ang ST1 (30%), ST2 (30%), at TE (40%) sub-weights plus custom grading formulas kung kailangan ng section mo.',
    bullets: [
      'Term 1–3 Revised K–12 (MATATAG) structure',
      'SY 2026–2027 Adjusted Table at SY 2027–2028+ Zero-Based modes',
      'Automatic Advancing hanggang Emerging descriptors',
    ],
    image: '/showcase/01-class-record.png',
    imageAlt: 'GuroHelper Term 1 Class Record sa Android dark mode',
  },
  {
    id: 'smart-scan',
    tabLabel: 'Smart Scan',
    eyebrow: 'Offline Smart Scan',
    headline: 'I-scan ang OMR o handwritten paper kahit walang signal.',
    body: 'Mag-print ng A4 bubble sheet PDF at i-check offline gamit ang camera ng phone. Agad nahuhuli ng scanner ang multi-shaded bubbles, pen cross-outs, at duplicate papers bago pumasok sa Class Record.',
    bullets: [
      'Offline OMR bubble scanner + Manual Entry (No Photo)',
      'Duplicate paper guard para hindi madoble ang sync',
      'Optional BYOK Vision AI na may per-photo Privacy Header Mask',
    ],
    image: '/showcase/02-smart-scan.png',
    imageAlt: 'GuroHelper Smart Scan screen sa Android dark mode',
  },
  {
    id: 'classes-sync',
    tabLabel: 'Roster Sync',
    eyebrow: 'Multi-Subject Student Sync',
    headline: 'Mag-add ng estudyante nang isang beses para sa lahat ng subject.',
    body: 'Gawin ang buong Revised K–12 subject load ng section mo sa isang click, at i-sync ang class list nang may automatic alphabetical numbering (1..N) at deduplication sa LRN o pangalan.',
    bullets: [
      'One-tap All Subjects for Section setup',
      'Automatic 1..N alphabetical numbering para sa Smart Scan',
      'Bulk roster import na walang paulit-ulit na encoding',
    ],
    image: '/showcase/03-classes-sync.png',
    imageAlt: 'GuroHelper Classes at Multi-Subject Sync screen',
  },
  {
    id: 'insights',
    tabLabel: 'SF9 Insights',
    eyebrow: 'Student Insights at SF9 Remarks',
    headline: 'Makita agad ang nanganganib na grado at tapusin ang SF9.',
    body: 'May early-warning alerts, item analysis, at bilingual English o Filipino SF9 report card remarks na handang i-review at i-copy bago mag-release ng card.',
    bullets: [
      'Early-warning alerts sa mga learner na bumababa ang score',
      'Item analysis para malaman kung aling tanong ang mahirap',
      'Offline EN/FIL SF9 remarks templates + optional AI draft',
    ],
    image: '/showcase/04-student-insights.png',
    imageAlt: 'GuroHelper Student Insights at SF9 Remarks screen',
  },
  {
    id: 'export',
    tabLabel: '.xlsx Export',
    eyebrow: 'DepEd .xlsx Export at .json Backup',
    headline: 'Live-formula Excel at full backup sa isang tap.',
    body: 'I-export ang 5-sheet .xlsx E-Class Record direkta sa Android Downloads o iOS Share Sheet. May hiwalay na .json backup para sa buong database mo, at hindi kasama roon ang anumang API key.',
    bullets: [
      'TERM 1, TERM 2, TERM 3, FINAL GRADES, at HELPER sheets',
      'Live Excel formulas na puwedeng buksan at i-verify sa laptop',
      'One-tap .json restore (merge o replace) sa bagong device',
    ],
    image: '/showcase/05-export-privacy.png',
    imageAlt: 'GuroHelper Export at RA 10173 Offline Backup screen',
  },
];

const FAQS = [
  {
    q: 'Kailangan ba ng internet o load para magamit ang GuroHelper?',
    a: 'Hindi. Kapag na-open at na-install mo na ang PWA sa Chrome o Safari, gumagana offline ang Class Record, OMR bubble scanner, Student Insights, at .xlsx export. Internet lang ang kailangan kung pipiliin mong gamitin ang optional BYOK Vision AI o cloud AI remarks.',
  },
  {
    q: 'Sumusunod ba ito sa DepEd Order No. 015, s. 2026?',
    a: 'Oo. Naka-setup ang Term 1–3 Trimester weights (Core 20/50/30 kasama ang Makabansa, Applied 20/60/20, GMRC 20/50/30), ST1/ST2/TE sub-weights, at parehong SY 2026–2027 Adjusted Table at SY 2027–2028+ Zero-Based transmutation. Independent tool ang GuroHelper at hindi opisyal na ineendorso ng DepEd, kaya siguraduhin pa ring i-review ang exported .xlsx file ayon sa template ng division ninyo.',
  },
  {
    q: 'Paano kung masira o magpalit ako ng phone?',
    a: 'May Export .json Backup button sa Settings na puwede mong i-save sa Google Drive, USB, o email sa sarili mo, at i-restore sa bagong phone sa ilang segundo.',
  },
  {
    q: 'Ligtas ba ang pangalan at LRN ng mga bata kung gagamit ng Vision AI?',
    a: 'Oo. Optional lang ang Vision AI (Bring Your Own Key). Naka-off ang camera at AI by default. May per-photo Privacy Header Mask slider para takpan ang pangalan sa itaas ng papel, at inaalis ng app ang lahat ng student names at LRNs bago lumabas ang request.',
  },
  {
    q: 'Magkano ang GuroHelper?',
    a: 'Libre gamitin ang buong offline Class Record, OMR scanner, Insights, at .xlsx export nang walang ads o account. Kung gagamit ka ng optional BYOK AI, sarili mong API key (tulad ng Google AI Studio free tier) ang ilalagay mo sa Settings.',
  },
];

function PhoneFrame({
  src,
  alt,
  className = 'w-[250px] sm:w-[272px]',
  eager = false,
}: {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  return (
    <div
      className={`relative mx-auto rounded-[2.2rem] border-[6px] border-zinc-800 bg-[#09090b] p-1.5 shadow-[0_24px_70px_-15px_rgba(0,0,0,0.85)] ring-1 ring-white/10 ${className}`}
    >
      <div className="mx-auto mb-1.5 h-1.5 w-12 rounded-full bg-zinc-800" aria-hidden="true" />
      <div className="overflow-hidden rounded-[1.7rem] bg-[#09090b]">
        <img
          src={src}
          alt={alt}
          className="block aspect-[9/19.5] w-full object-cover object-top"
          loading={eager ? 'eager' : 'lazy'}
        />
      </div>
    </div>
  );
}

export default function App() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeSlide, setActiveSlide] = useState(0);

  return (
    <div className="min-h-screen bg-[#09090b] text-[#f4f4f5]">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#09090b]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] rounded-lg">
            <img
              src="/app-icon.png"
              alt="GuroHelper icon"
              className="h-9 w-9 rounded-xl border border-white/10 bg-[#0f2b5b]"
            />
            <div>
              <span className="font-display text-base font-bold tracking-tight text-white">
                GuroHelper
              </span>
              <span className="hidden sm:block text-[11px] text-zinc-400">
                DO 015 Class Record &amp; Smart Scan
              </span>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm text-zinc-300" aria-label="Primary">
            <a href="#features" className="transition-colors hover:text-white">
              Mga Feature
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-white">
              Paano Gumagana
            </a>
            <a href="#privacy" className="transition-colors hover:text-white">
              Data Privacy
            </a>
            <a href="#faq" className="transition-colors hover:text-white">
              FAQ
            </a>
          </nav>

          <a
            href={APP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-xl bg-[#f59e0b] px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-[#fbbf24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]"
          >
            Buksan ang App
          </a>
        </div>
      </header>

      <main id="top">
        {/* Above-the-Fold Hero */}
        <section className="relative overflow-hidden border-b border-white/[0.07]">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(15,43,91,0.45),_transparent_55%),radial-gradient(ellipse_at_bottom_left,_rgba(245,158,11,0.08),_transparent_50%)]"
            aria-hidden="true"
          />

          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-10 lg:py-20">
            <div className="lg:col-span-6">
              <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#f59e0b]/25 bg-[#f59e0b]/10 px-3 py-1 text-xs font-medium text-[#fbbf24]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#f59e0b]" aria-hidden="true" />
                Para sa mga gurong Pilipino, Grades 1–10
              </p>

              <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:leading-[1.08]">
                Tapos na ang puyat sa E-Class Record.
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-300 sm:text-lg">
                I-scan ang mga quiz paper kahit walang Wi-Fi, awtomatikong mag-compute ayon sa
                DepEd Order No. 015, s. 2026, at mag-export ng 5-sheet{' '}
                <code className="rounded bg-zinc-800/90 px-1.5 py-0.5 text-sm text-amber-300">.xlsx</code>{' '}
                mula sa phone o laptop mo.
              </p>

              <div className="mt-7 flex flex-col items-start gap-3">
                <a
                  href={APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#f59e0b] px-6 py-3.5 text-base font-bold text-zinc-950 shadow-[0_12px_30px_-8px_rgba(245,158,11,0.45)] transition-all hover:bg-[#fbbf24] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]"
                >
                  Buksan ang GuroHelper
                </a>

                <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <WifiOff className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    Libre at gumagana offline (PWA)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    Walang sign-up. Nakatago sa device mo.
                  </span>
                </p>
              </div>
            </div>

            {/* Layered Desktop + Android Showcase */}
            <div className="lg:col-span-6">
              <div className="relative mx-auto max-w-xl sm:pb-6 sm:pr-8">
                {/* Desktop Class Record Frame */}
                <div className="hidden sm:block overflow-hidden rounded-2xl border border-white/10 bg-[#18181b] shadow-2xl">
                  <div className="flex items-center gap-2 border-b border-white/[0.07] bg-[#111114] px-3.5 py-2.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    <span className="ml-2 rounded bg-zinc-900 px-2.5 py-0.5 text-[11px] text-zinc-400">
                      guro-helper.vercel.app
                    </span>
                  </div>
                  <img
                    src="/showcase/06-desktop-class-record.png"
                    alt="GuroHelper Class Record desktop view sa dark mode"
                    className="block w-full object-cover"
                  />
                </div>

                {/* Overlapping Mobile Frame on Desktop / Centered on Mobile */}
                <div className="sm:absolute sm:bottom-0 sm:right-0">
                  <PhoneFrame
                    src="/showcase/01-class-record.png"
                    alt="GuroHelper Term 1 Class Record mobile preview"
                    className="w-[240px] sm:w-[158px]"
                    eager
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Verifiable Proof / Architecture Strip */}
        <section className="border-b border-white/[0.07] bg-[#111114]">
          <div className="mx-auto grid max-w-6xl divide-y divide-white/[0.07] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            <div className="p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#fbbf24]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                DO 015, s. 2026 Ready
              </div>
              <p className="mt-1.5 text-sm text-zinc-300">
                Term 1–3 Trimester weights at parehong SY 2026–2027 at SY 2027–2028+ transmutation.
              </p>
            </div>
            <div className="p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#fbbf24]">
                <ScanLine className="h-4 w-4" aria-hidden="true" />
                Offline OMR + Vision AI
              </div>
              <p className="mt-1.5 text-sm text-zinc-300">
                Gumagana sa phone kahit zero signal, may Privacy Header Mask sa optional AI.
              </p>
            </div>
            <div className="p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#fbbf24]">
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                5-Sheet .xlsx Export
              </div>
              <p className="mt-1.5 text-sm text-zinc-300">
                TERM 1, TERM 2, TERM 3, FINAL GRADES, at HELPER na may live Excel formulas.
              </p>
            </div>
            <div className="p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#fbbf24]">
                <Lock className="h-4 w-4" aria-hidden="true" />
                RA 10173 Local-First
              </div>
              <p className="mt-1.5 text-sm text-zinc-300">
                Nasa device mo lang ang pangalan, LRN, at grado ng mga bata.
              </p>
            </div>
          </div>
        </section>

        {/* Problem -> Relief Band */}
        <section className="border-b border-white/[0.07] py-14 sm:py-16">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Ginawa para hindi ka na mag-copy-paste ng 45 na pangalan sa hatinggabi.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-300">
              Madalas masira ang Excel formula kapag binubuksan sa maliit na screen ng phone, at
              lalong mabagal kung wala pang Wi-Fi sa faculty room. Sa GuroHelper, iisang tap lang
              ang setup ng klase at pag-check ng papel bago ka umuwi.
            </p>
          </div>
        </section>

        {/* Interactive Mobile Showcase Strip + Feature Walkthrough */}
        <section id="features" className="border-b border-white/[0.07] py-14 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
                  Mula pag-check hanggang Excel submission
                </h2>
                <p className="mt-2 max-w-xl text-sm text-zinc-400 sm:text-base">
                  Pumili ng screen sa ibaba para makita ang aktwal na app workflow sa phone.
                </p>
              </div>
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="App feature screens">
                {FEATURES.map((item, idx) => {
                  const selected = idx === activeSlide;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveSlide(idx)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#f59e0b] text-zinc-950 font-semibold'
                          : 'border border-white/10 bg-[#18181b] text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      {item.tabLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Spotlight Stage */}
            <div className="mb-16 grid items-center gap-8 rounded-3xl border border-white/[0.08] bg-[#18181b] p-6 sm:p-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="text-xs font-semibold tracking-wide text-[#fbbf24]">
                  {FEATURES[activeSlide].eyebrow}
                </p>
                <h3 className="font-display mt-2 text-2xl font-bold text-white sm:text-3xl">
                  {FEATURES[activeSlide].headline}
                </h3>
                <p className="mt-3 text-base leading-relaxed text-zinc-300">
                  {FEATURES[activeSlide].body}
                </p>
                <ul className="mt-5 space-y-2.5">
                  {FEATURES[activeSlide].bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2.5 text-sm text-zinc-200">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                        aria-hidden="true"
                      />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:col-span-6">
                <PhoneFrame
                  src={FEATURES[activeSlide].image}
                  alt={FEATURES[activeSlide].imageAlt}
                  eager
                />
              </div>
            </div>

            {/* Full 5-Screen Play Store Strip */}
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
              {FEATURES.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  className={`group text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                    idx === activeSlide
                      ? 'border-[#f59e0b]/60 bg-[#18181b]'
                      : 'border-white/[0.07] bg-[#111114] hover:border-white/20'
                  }`}
                >
                  <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#09090b]">
                    <img
                      src={item.image}
                      alt={item.imageAlt}
                      className="aspect-[9/19] w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                      loading="lazy"
                    />
                  </div>
                  <p className="mt-3 text-xs font-semibold text-[#fbbf24]">{item.eyebrow}</p>
                  <p className="mt-1 text-sm font-medium text-zinc-100 leading-snug">
                    {item.headline}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-b border-white/[0.07] bg-[#111114] py-14 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Tatlong hakbang mula roster hanggang submission.
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.08] bg-[#18181b] p-6">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0f2b5b] text-sm font-bold text-[#fbbf24]">
                  1
                </div>
                <h3 className="font-display mt-4 text-lg font-bold text-white">
                  Piliin ang Grade Level at Section
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  Gumawa ng isang subject o lahat ng MATATAG subjects ng section sa isang tap, at
                  i-sync ang roster nang may 1..N numbering.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#18181b] p-6">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0f2b5b] text-sm font-bold text-[#fbbf24]">
                  2
                </div>
                <h3 className="font-display mt-4 text-lg font-bold text-white">
                  I-scan o I-encode ang Scores
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  Gamitin ang offline OMR camera, Manual Entry, o privacy-masked Vision AI. I-review
                  ang anumang flagged bubble bago i-sync.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#18181b] p-6">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0f2b5b] text-sm font-bold text-[#fbbf24]">
                  3
                </div>
                <h3 className="font-display mt-4 text-lg font-bold text-white">
                  I-export ang .xlsx E-Class Record
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  I-download o i-share ang 5-sheet live-formula workbook pagkatapos ng Term, kasama
                  ang `.json` backup para ligtas ang records mo.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Privacy & Compliance Section */}
        <section id="privacy" className="border-b border-white/[0.07] py-14 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Student data sa phone mo. Ikaw pa rin ang may hawak.
              </h2>
              <p className="mt-3 text-base text-zinc-300">
                Dinisenyo alinsunod sa Philippine Data Privacy Act (RA 10173) at DepEd Order No. 3,
                s. 2026 para sa responsableng paggamit ng AI.
              </p>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.08] bg-[#18181b] p-6">
                <Users className="h-6 w-6 text-[#fbbf24]" aria-hidden="true" />
                <h3 className="font-display mt-4 text-base font-bold text-white">
                  Local-First IndexedDB (RA 10173)
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  Nasa sariling browser storage (GuroHelperDB) ang lahat ng student records, LRN, at
                  scores. Walang GuroHelper server na nag-iimbak ng class list mo.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#18181b] p-6">
                <ShieldCheck className="h-6 w-6 text-[#fbbf24]" aria-hidden="true" />
                <h3 className="font-display mt-4 text-base font-bold text-white">
                  Privacy Header Mask sa Vision AI
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  Naka-off ang camera at AI by default. Kung gagamit ka ng sarili mong Gemini,
                  OpenAI, o Ollama key, tinatakpan ng Privacy Header Mask ang pangalan at inaalis
                  ang LRN bago lumabas ang cropped paper.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#18181b] p-6">
                <Sparkles className="h-6 w-6 text-[#fbbf24]" aria-hidden="true" />
                <h3 className="font-display mt-4 text-base font-bold text-white">
                  Teacher Verification (DO No. 3, s. 2026)
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  Pinapaalala ng app ang responsableng paggamit ng AI. Lahat ng scanned scores at
                  AI-drafted SF9 remarks ay may review step bago i-save sa opisyal mong record.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-b border-white/[0.07] bg-[#111114] py-14 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Mga madalas itanong ng mga guro
            </h2>

            <div className="mt-8 divide-y divide-white/[0.08] rounded-2xl border border-white/[0.08] bg-[#18181b]">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-white hover:bg-white/[0.02] sm:px-6 sm:text-base cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${
                          isOpen ? 'rotate-180 text-[#fbbf24]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 text-sm leading-relaxed text-zinc-300 sm:px-6">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
            <div className="rounded-3xl border border-[#f59e0b]/20 bg-gradient-to-b from-[#0f2b5b]/50 to-[#18181b] p-8 sm:p-12">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                Subukan sa susunod mong quiz ngayong linggo.
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-300 sm:text-base">
                Walang sign-up at walang bayad para magsimula. Buksan sa Chrome o Safari at i-install
                sa home screen para magamit kahit offline.
              </p>
              <div className="mt-7 flex flex-col items-center gap-3">
                <a
                  href={APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#f59e0b] px-7 py-3.5 text-base font-bold text-zinc-950 shadow-[0_12px_30px_-8px_rgba(245,158,11,0.45)] transition-all hover:bg-[#fbbf24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Buksan ang GuroHelper
                </a>
                <p className="text-xs text-zinc-400">
                  Tip: I-tap ang &ldquo;Add to Home Screen&rdquo; sa Chrome o Safari para maging offline app sa phone o laptop.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.07] bg-[#09090b] py-8">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <img src="/app-icon.png" alt="" className="h-7 w-7 rounded-lg" />
              <span className="font-display text-sm font-bold text-white">GuroHelper</span>
            </div>
            <p className="text-xs text-zinc-400">
              Live PWA:{' '}
              <a
                href={APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#fbbf24] underline underline-offset-2 hover:text-amber-300"
              >
                {APP_URL}
              </a>
            </p>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-zinc-500">
            Disclaimer: Ang GuroHelper ay isang independent teacher productivity tool at hindi
            opisyal na kaanib o ineendorso ng Department of Education (DepEd). Nananatiling nasa
            guro ang final verification ng lahat ng grado.
          </p>
        </div>
      </footer>
    </div>
  );
}
