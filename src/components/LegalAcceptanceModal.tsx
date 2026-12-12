import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowUpRight,
  FileText,
  Lock,
  Shield,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { db } from '../db/database';
import { updateSettings } from '../db/repositories';
import { LEGAL_VERSION, NON_AFFILIATION_DISCLAIMER } from '../content/legal';
import { LegalDocumentModal, type LegalDocumentType } from './LegalDocumentModal';

export function LegalAcceptanceModal() {
  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activePolicyModal, setActivePolicyModal] = useState<LegalDocumentType | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  if (!settings || settings.acceptedLegalAt !== null) {
    return null;
  }

  const handleConfirm = async () => {
    if (!accepted || saving) return;
    setSaving(true);
    try {
      await updateSettings({
        acceptedLegalAt: new Date().toISOString(),
        acceptedLegalVersion: LEGAL_VERSION,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/80"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
        {/* Institutional Header */}
        <div className="bg-[#0F2B5B] px-6 py-5 text-white dark:border-b dark:border-white/[0.06] dark:bg-[#111114]/90">
          <div className="flex items-center gap-3">
            {logoFailed ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F59E0B] text-[#0F2B5B]">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </div>
            ) : (
              <img
                src="/pwa-192x192.png"
                alt="GuroHelper Logo"
                onError={() => setLogoFailed(true)}
                className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-white/25"
              />
            )}
            <div>
              <h2 id="legal-modal-title" className="text-lg font-bold tracking-tight">
                Welcome to GuroHelper
              </h2>
              <p className="text-xs text-blue-100">
                Before we begin, please review how your data and grades are protected.
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-y-contain px-4 py-4 sm:px-6 sm:py-5">
          <ul className="space-y-3">
            <li className="flex items-start gap-3 rounded-xl border border-slate-200/60 bg-[#F8FAFC] p-3.5 dark:border-white/[0.06] dark:bg-[#111114]/90">
              <Lock
                className="mt-0.5 h-5 w-5 shrink-0 text-[#0038A8] dark:text-[#38BDF8]"
                aria-hidden="true"
              />
              <div className="text-sm text-slate-700 dark:text-zinc-300">
                <span className="font-semibold text-slate-900 dark:text-[#F4F4F5]">
                  100% Local-First Privacy (RA 10173):
                </span>{' '}
                Your student rosters, LRNs, and scores stay right on this device in your
                browser’s IndexedDB storage—never uploaded to external servers.
              </div>
            </li>
            <li className="flex items-start gap-3 rounded-xl border border-slate-200/60 bg-[#F8FAFC] p-3.5 dark:border-white/[0.06] dark:bg-[#111114]/90">
              <UserCheck
                className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D] dark:text-[#10B981]"
                aria-hidden="true"
              />
              <div className="text-sm text-slate-700 dark:text-zinc-300">
                <span className="font-semibold text-slate-900 dark:text-[#F4F4F5]">
                  Teacher Verifies All Grades:
                </span>{' '}
                GuroHelper helps compute DepEd Order No. 8, s. 2015 and custom grades,
                and you always verify final marks before official submission.
              </div>
            </li>
            <li className="flex items-start gap-3 rounded-xl border border-amber-200/75 bg-amber-50/70 p-3.5 dark:border-amber-500/20 dark:bg-amber-500/[0.07]">
              <FileText
                className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706] dark:text-[#F59E0B]"
                aria-hidden="true"
              />
              <div className="text-sm text-slate-700 dark:text-zinc-300">
                <span className="font-semibold text-slate-900 dark:text-[#F4F4F5]">
                  Independent Non-DepEd Tool:
                </span>{' '}
                {NON_AFFILIATION_DISCLAIMER}
              </div>
            </li>
          </ul>

          {/* Popup Policy Document Links */}
          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
              Review Terms &amp; Privacy Policy
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setActivePolicyModal('eula')}
                className="flex min-h-[60px] items-center justify-between gap-2.5 rounded-xl border border-slate-200/75 bg-slate-50/85 px-3.5 py-2.5 text-left transition hover:border-[#0038A8]/40 hover:bg-[#EFF6FF]/60 dark:border-white/[0.08] dark:bg-white/[0.03] dark:hover:border-[#38BDF8]/40 dark:hover:bg-white/[0.06]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <FileText
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#0038A8] dark:text-[#38BDF8]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                      Terms of Use (EULA)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                      Version {LEGAL_VERSION}
                    </div>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-[#0038A8] ring-1 ring-slate-200/80 dark:bg-[#111114] dark:text-[#38BDF8] dark:ring-white/[0.08]">
                  Read
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActivePolicyModal('privacy')}
                className="flex min-h-[60px] items-center justify-between gap-2.5 rounded-xl border border-slate-200/75 bg-slate-50/85 px-3.5 py-2.5 text-left transition hover:border-[#0038A8]/40 hover:bg-[#EFF6FF]/60 dark:border-white/[0.08] dark:bg-white/[0.03] dark:hover:border-[#38BDF8]/40 dark:hover:bg-white/[0.06]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Shield
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D] dark:text-[#34D399]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                      Privacy Policy
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                      RA 10173 Aligned
                    </div>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-[#0038A8] ring-1 ring-slate-200/80 dark:bg-[#111114] dark:text-[#38BDF8] dark:ring-white/[0.08]">
                  Read
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Consent Footer */}
        <div className="border-t border-slate-200/60 bg-[#F8FAFC] px-6 py-4 dark:border-white/[0.06] dark:bg-white/[0.03]">
          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm text-slate-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300/75 text-[#0038A8] focus:ring-2 focus:ring-[#0038A8]/25 dark:border-white/[0.14] dark:bg-[#111114] dark:text-[#38BDF8] dark:focus:ring-[#38BDF8]/25"
            />
            <span>
              I have reviewed and accept the Terms of Use (EULA) and Privacy Policy, and
              understand that GuroHelper is an independent assistive tool.
            </span>
          </label>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={!accepted || saving}
              onClick={handleConfirm}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#0038A8] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] focus:outline-none focus:ring-2 focus:ring-[#0038A8] focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 sm:w-auto dark:bg-[#009BDE] dark:hover:bg-[#0284C7] dark:focus:ring-[#38BDF8] dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
            >
              {saving ? 'Saving...' : 'Get Started with GuroHelper'}
            </button>
          </div>
        </div>
      </div>

      {activePolicyModal && (
        <LegalDocumentModal
          initialDoc={activePolicyModal}
          docs={['eula', 'privacy']}
          onClose={() => setActivePolicyModal(null)}
        />
      )}
    </div>
  );
}

export default LegalAcceptanceModal;
