import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  KeyRound,
  Maximize2,
  X,
} from 'lucide-react';

interface GeminiApiKeyTutorialProps {
  isOpen: boolean;
  onToggle: () => void;
  onFocusApiKeyInput?: () => void;
}

interface TutorialLightboxImage {
  src: string;
  alt: string;
  caption: string;
}

export function GeminiApiKeyTutorial({
  isOpen,
  onToggle,
  onFocusApiKeyInput,
}: GeminiApiKeyTutorialProps) {
  const [zoomedImage, setZoomedImage] = useState<TutorialLightboxImage | null>(null);

  useEffect(() => {
    if (!zoomedImage) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomedImage(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoomedImage]);

  const openLightbox = (img: TutorialLightboxImage) => {
    setZoomedImage(img);
  };

  return (
    <div className="min-w-0 rounded-xl border border-slate-200/75 bg-slate-50/80 dark:border-white/[0.08] dark:bg-[#111114]/90">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
              <KeyRound className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                How to Create &amp; Add a Free Gemini API Key (4 Steps)
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                Quick visual walkthrough using Google AI Studio — tap any screenshot to zoom.
              </p>
            </div>
          </div>

          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-slate-600 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-300">
            {isOpen ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
        </button>

        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#0038A8]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#0038A8] transition hover:bg-[#EFF6FF] dark:border-[#38BDF8]/35 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
        >
          <span>Open Google AI Studio</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Collapsible 4-Step Walkthrough */}
      {isOpen && (
        <div className="border-t border-slate-200/70 p-4 dark:border-white/[0.06]">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Step 1 */}
            <article className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-slate-200/75 bg-white p-3.5 dark:border-white/[0.07] dark:bg-[#18181B]/95">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0038A8] text-xs font-bold text-white tabular-nums dark:bg-[#009BDE]">
                    1
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                    Open Google AI Studio
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                  Search <strong>&ldquo;Google AI Studio API key&rdquo;</strong> or visit{' '}
                  <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] dark:bg-white/[0.06]">
                    aistudio.google.com
                  </code>{' '}
                  and open <strong>Using Gemini API keys</strong>.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  openLightbox({
                    src: '/guides/gemini-api-step1-search.png',
                    alt: 'Step 1: Search result for Google AI Studio Using Gemini API keys',
                    caption: 'Step 1 — Open Google AI Studio (aistudio.google.com)',
                  })
                }
                className="group relative overflow-hidden rounded-lg border border-slate-200/80 bg-zinc-950 text-left focus:outline-none focus:ring-2 focus:ring-[#0038A8] dark:border-white/[0.08] dark:focus:ring-[#38BDF8]"
              >
                <img
                  src="/guides/gemini-api-step1-search.png"
                  alt="Google Search result showing Google AI Studio Using Gemini API keys"
                  className="h-36 w-full object-contain bg-zinc-950 transition-transform duration-200 group-hover:scale-[1.02]"
                  loading="lazy"
                />
                <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                  <Maximize2 className="h-3 w-3" aria-hidden="true" />
                  Zoom
                </span>
              </button>
            </article>

            {/* Step 2 */}
            <article className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-slate-200/75 bg-white p-3.5 dark:border-white/[0.07] dark:bg-[#18181B]/95">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0038A8] text-xs font-bold text-white tabular-nums dark:bg-[#009BDE]">
                    2
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                    Click &ldquo;Create or view a Gemini API Key&rdquo;
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                  Click the white <strong>Create or view a Gemini API Key</strong> button (or{' '}
                  <strong>Get API key</strong> in the top-right), then sign in with your Google/Gmail
                  account and accept the AI Studio terms if prompted.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  openLightbox({
                    src: '/guides/gemini-api-step2-docs.jpg',
                    alt: 'Step 2: Google AI Studio documentation page with Create or view a Gemini API Key button',
                    caption: 'Step 2 — Click "Create or view a Gemini API Key" and sign in',
                  })
                }
                className="group relative overflow-hidden rounded-lg border border-slate-200/80 bg-zinc-950 text-left focus:outline-none focus:ring-2 focus:ring-[#0038A8] dark:border-white/[0.08] dark:focus:ring-[#38BDF8]"
              >
                <img
                  src="/guides/gemini-api-step2-docs.jpg"
                  alt="Google AI Studio docs showing the Create or view a Gemini API Key button"
                  className="h-36 w-full object-cover object-left-top transition-transform duration-200 group-hover:scale-[1.02]"
                  loading="lazy"
                />
                <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                  <Maximize2 className="h-3 w-3" aria-hidden="true" />
                  Zoom
                </span>
              </button>
            </article>

            {/* Step 3 */}
            <article className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-slate-200/75 bg-white p-3.5 dark:border-white/[0.07] dark:bg-[#18181B]/95">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0038A8] text-xs font-bold text-white tabular-nums dark:bg-[#009BDE]">
                    3
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                    Create &amp; Copy Your API Key
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                  On the <strong>API Keys</strong> dashboard, click{' '}
                  <strong>+ Create API key</strong> (top-right) and choose or create a project — or
                  if a <strong>Default Gemini API Key (Free tier)</strong> already appears, click its{' '}
                  <strong>Copy</strong> icon to copy the{' '}
                  <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] dark:bg-white/[0.06]">
                    AIza...
                  </code>{' '}
                  key.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  openLightbox({
                    src: '/guides/gemini-api-step3-keys.png',
                    alt: 'Step 3: Google AI Studio API Keys dashboard showing Create API key button and copy icon',
                    caption: 'Step 3 — Click Create API key or copy your existing Free tier key',
                  })
                }
                className="group relative overflow-hidden rounded-lg border border-slate-200/80 bg-zinc-950 text-left focus:outline-none focus:ring-2 focus:ring-[#0038A8] dark:border-white/[0.08] dark:focus:ring-[#38BDF8]"
              >
                <img
                  src="/guides/gemini-api-step3-keys.png"
                  alt="Google AI Studio API Keys list showing Default Gemini API Key and Create API key button"
                  className="h-36 w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.02]"
                  loading="lazy"
                />
                <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                  <Maximize2 className="h-3 w-3" aria-hidden="true" />
                  Zoom
                </span>
              </button>
            </article>

            {/* Step 4 */}
            <article className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-slate-200/75 bg-white p-3.5 dark:border-white/[0.07] dark:bg-[#18181B]/95">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#15803D] text-xs font-bold text-white tabular-nums dark:bg-[#10B981] dark:text-zinc-950">
                    4
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                    Paste &amp; Enable in GuroHelper
                  </h3>
                </div>
                <ul className="space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                  <li>
                    <strong>a.</strong> Check the <strong>RA 10173 Privacy &amp; Verification Notice</strong>{' '}
                    box above.
                  </li>
                  <li>
                    <strong>b.</strong> Switch <strong>Enable Optional BYOK AI Features</strong> to{' '}
                    <strong>AI Enabled</strong>.
                  </li>
                  <li>
                    <strong>c.</strong> Keep <strong>Google Gemini</strong> selected and paste your{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] dark:bg-white/[0.06]">
                      AIza...
                    </code>{' '}
                    key into <strong>API Key</strong> below.
                  </li>
                  <li>
                    <strong>d.</strong> Click <strong>Test Connection</strong>, then click{' '}
                    <strong>Save AI Settings</strong>.
                  </li>
                </ul>
              </div>

              {onFocusApiKeyInput && (
                <button
                  type="button"
                  onClick={onFocusApiKeyInput}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#0038A8] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Jump to API Key Field</span>
                </button>
              )}
            </article>
          </div>
        </div>
      )}

      {/* Lightbox Modal for Zooming Tutorial Screenshots */}
      {zoomedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedImage.caption}
          onClick={() => setZoomedImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-xs sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#18181B] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white">
              <span className="min-w-0 truncate text-xs font-semibold sm:text-sm">
                {zoomedImage.caption}
              </span>
              <button
                type="button"
                onClick={() => setZoomedImage(null)}
                aria-label="Close screenshot preview"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-auto bg-black p-2 sm:p-4">
              <img
                src={zoomedImage.src}
                alt={zoomedImage.alt}
                className="mx-auto max-h-[76dvh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default GeminiApiKeyTutorial;
