import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Scale, Shield, X } from 'lucide-react';
import {
  EULA_SECTIONS,
  LEGAL_VERSION,
  NON_AFFILIATION_DISCLAIMER,
  OPEN_SOURCE_LICENSES,
  PRIVACY_POLICY_SECTIONS,
} from '../content/legal';

export type LegalDocumentType = 'eula' | 'privacy' | 'licenses';

interface LegalDocumentModalProps {
  initialDoc: LegalDocumentType;
  docs?: LegalDocumentType[];
  onClose: () => void;
}

const DOC_META: Record<
  LegalDocumentType,
  {
    title: string;
    subtitle: string;
    tabLabel: string;
    icon: typeof FileText;
  }
> = {
  eula: {
    title: `Terms of Use (EULA — v${LEGAL_VERSION})`,
    subtitle: 'Assistive tool terms, teacher verification responsibility, and governing law.',
    tabLabel: 'Terms of Use (EULA)',
    icon: FileText,
  },
  privacy: {
    title: 'Privacy Policy (RA 10173 — Data Privacy Act)',
    subtitle: 'Local-first storage, camera privacy, and optional BYOK AI safeguards.',
    tabLabel: 'Privacy Policy (RA 10173)',
    icon: Shield,
  },
  licenses: {
    title: 'Open-Source Licenses',
    subtitle: 'Commercial-friendly libraries powering GuroHelper offline.',
    tabLabel: 'Open-Source Licenses',
    icon: Scale,
  },
};

export function LegalDocumentModal({
  initialDoc,
  docs = ['eula', 'privacy', 'licenses'],
  onClose,
}: LegalDocumentModalProps) {
  const [activeDoc, setActiveDoc] = useState<LegalDocumentType>(initialDoc);

  useEffect(() => {
    setActiveDoc(initialDoc);
  }, [initialDoc]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const meta = DOC_META[activeDoc];
  const HeaderIcon = meta.icon;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-doc-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/70 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/80"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/65 bg-white shadow-[0_4px_24px_rgba(15,23,42,0.18)] dark:border-white/[0.08] dark:bg-[#18181B]/95 dark:shadow-[0_12px_36px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.04)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 bg-[#0F2B5B] px-5 py-4 text-white sm:px-6 dark:border-b dark:border-white/[0.07] dark:bg-[#111114]">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-[#F59E0B] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
              <HeaderIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="legal-doc-modal-title" className="text-base font-bold tracking-tight sm:text-lg">
                {meta.title}
              </h2>
              <p className="mt-0.5 text-xs text-blue-100 dark:text-[#A1A1AA]">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close document popup"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-blue-100 transition hover:bg-white/15 hover:text-white dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Document Switch Bar */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200/65 bg-slate-50/90 px-5 py-3 sm:px-6 dark:border-white/[0.06] dark:bg-[#111114]/70">
          {docs.map((docId) => {
            const docMeta = DOC_META[docId];
            const Icon = docMeta.icon;
            const active = activeDoc === docId;
            return (
              <button
                key={docId}
                type="button"
                onClick={() => setActiveDoc(docId)}
                aria-pressed={active}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                    : 'border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#18181B] dark:text-zinc-300 dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{docMeta.tabLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Document Content */}
        <div className="flex-1 overflow-y-auto overscroll-y-contain p-4 sm:p-6">
          {activeDoc === 'eula' && (
            <div className="space-y-3.5">
              {EULA_SECTIONS.map((sec) => (
                <section
                  key={sec.title}
                  className="rounded-xl border border-slate-200/65 bg-slate-50/75 p-4 dark:border-white/[0.06] dark:bg-[#111114]/90"
                >
                  <h3 className="text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                    {sec.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
                    {sec.body}
                  </p>
                </section>
              ))}
            </div>
          )}

          {activeDoc === 'privacy' && (
            <div className="space-y-3.5">
              {PRIVACY_POLICY_SECTIONS.map((sec) => (
                <section
                  key={sec.title}
                  className="rounded-xl border border-slate-200/65 bg-slate-50/75 p-4 dark:border-white/[0.06] dark:bg-[#111114]/90"
                >
                  <h3 className="text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                    {sec.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
                    {sec.body}
                  </p>
                </section>
              ))}
            </div>
          )}

          {activeDoc === 'licenses' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200/65 dark:border-white/[0.06]">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/60 bg-slate-50/80 text-xs uppercase text-slate-500 dark:border-white/[0.06] dark:bg-[#111114] dark:text-[#A1A1AA]">
                    <th className="px-4 py-2.5">Package</th>
                    <th className="px-4 py-2.5">Version</th>
                    <th className="px-4 py-2.5">License</th>
                    <th className="px-4 py-2.5">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                  {OPEN_SOURCE_LICENSES.map((pkg) => (
                    <tr key={pkg.name}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-[#F4F4F5]">
                        {pkg.name}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-600 dark:text-[#A1A1AA]">
                        {pkg.version}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#15803D] dark:bg-emerald-500/15 dark:text-[#10B981]">
                          {pkg.license}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-zinc-300">
                        {pkg.purpose}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-3 border-t border-slate-200/60 bg-slate-50/85 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-white/[0.06] dark:bg-white/[0.03]">
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-[#A1A1AA]">
            {NON_AFFILIATION_DISCLAIMER}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#0038A8] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}

export default LegalDocumentModal;
