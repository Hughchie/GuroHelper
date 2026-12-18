import React from 'react';
import { AlertCircle, X } from 'lucide-react';
import type { ClassSection, CompetencyStatus, Quarter } from '../../types/models';
import {
  CARD_CLASS,
  INPUT_CLASS,
  TEXTAREA_CLASS,
  type MelcFormDraft,
} from './curriculumHelpers';

export interface MelcEditorModalProps {
  melcModal: MelcFormDraft;
  activeClass: ClassSection | null;
  activeQuarter: Quarter;
  melcFormError: string | null;
  savingMelc: boolean;
  melcErrorRef: React.RefObject<HTMLDivElement | null>;
  melcModalScrollRef: React.RefObject<HTMLDivElement | null>;
  onChange: React.Dispatch<React.SetStateAction<MelcFormDraft | null>>;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export function MelcEditorModal({
  melcModal,
  activeClass,
  activeQuarter,
  melcFormError,
  savingMelc,
  melcErrorRef,
  melcModalScrollRef,
  onChange,
  onSubmit,
  onClose,
}: MelcEditorModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-4 dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="melc-modal-title"
    >
      <div
        ref={melcModalScrollRef}
        className={`${CARD_CLASS} max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-y-contain p-4 sm:p-6`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="melc-modal-title"
              className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]"
            >
              {melcModal.id ? 'Edit MELC Competency' : 'Add MELC Competency'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
              {activeClass?.name} · Term {activeQuarter}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          {melcFormError && (
            <div
              ref={melcErrorRef}
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-[#CE1126] dark:border-red-500/30 dark:bg-red-950/35 dark:text-[#F87171]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{melcFormError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="melc-code"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
              >
                MELC Code *
              </label>
              <input
                id="melc-code"
                type="text"
                required
                value={melcModal.code}
                onChange={(e) =>
                  onChange((p) => (p ? { ...p, code: e.target.value } : p))
                }
                placeholder="e.g. M7NS-Ia-1"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="melc-week"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
              >
                Week Label
              </label>
              <input
                id="melc-week"
                type="text"
                value={melcModal.weekLabel}
                onChange={(e) =>
                  onChange((p) => (p ? { ...p, weekLabel: e.target.value } : p))
                }
                placeholder="e.g. Weeks 1–2"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="melc-title"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
            >
              Competency Description *
            </label>
            <textarea
              id="melc-title"
              required
              rows={3}
              value={melcModal.title}
              onChange={(e) =>
                onChange((p) => (p ? { ...p, title: e.target.value } : p))
              }
              placeholder="Describe the learning competency..."
              className={TEXTAREA_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="melc-domain"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
              >
                Domain / Strand
              </label>
              <input
                id="melc-domain"
                type="text"
                value={melcModal.domain}
                onChange={(e) =>
                  onChange((p) => (p ? { ...p, domain: e.target.value } : p))
                }
                placeholder="e.g. Number Sense"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="melc-status"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
              >
                Pacing Status
              </label>
              <select
                id="melc-status"
                value={melcModal.status}
                onChange={(e) =>
                  onChange((p) =>
                    p ? { ...p, status: e.target.value as CompetencyStatus } : p,
                  )
                }
                className={INPUT_CLASS}
              >
                <option value="planned">Planned</option>
                <option value="taught">Taught</option>
                <option value="assessed">Assessed</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="melc-notes"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-200"
            >
              Teacher Notes
            </label>
            <textarea
              id="melc-notes"
              rows={2}
              value={melcModal.notes}
              onChange={(e) =>
                onChange((p) => (p ? { ...p, notes: e.target.value } : p))
              }
              placeholder="Optional teaching notes or remediation reminders..."
              className={TEXTAREA_CLASS}
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200/80 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingMelc}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 text-sm font-semibold text-white hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              {savingMelc ? 'Saving...' : melcModal.id ? 'Save Changes' : 'Add MELC'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
