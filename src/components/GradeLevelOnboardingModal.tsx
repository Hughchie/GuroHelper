import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, GraduationCap, School } from 'lucide-react';
import { db } from '../db/database';
import { updateSettings } from '../db/repositories';
import type { GradeLevelBand } from '../types/models';

const ELEMENTARY_GRADES = [1, 2, 3, 4, 5, 6];
const HIGHSCHOOL_GRADES = [7, 8, 9, 10];

export function GradeLevelOnboardingModal() {
  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const [step, setStep] = useState<1 | 2>(1);
  const [band, setBand] = useState<GradeLevelBand>('elementary');
  const [selectedGrades, setSelectedGrades] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  // Wait until settings load and legal acceptance is complete
  if (!settings || !settings.acceptedLegalAt) {
    return null;
  }

  // Already completed onboarding
  if (settings.gradeLevelConfig?.onboardingCompletedAt) {
    return null;
  }

  const availableGrades =
    band === 'elementary'
      ? ELEMENTARY_GRADES
      : band === 'highschool'
        ? HIGHSCHOOL_GRADES
        : [...ELEMENTARY_GRADES, ...HIGHSCHOOL_GRADES];

  const handleChooseBand = (nextBand: GradeLevelBand) => {
    setBand(nextBand);
    const nextAvailable =
      nextBand === 'elementary'
        ? ELEMENTARY_GRADES
        : nextBand === 'highschool'
          ? HIGHSCHOOL_GRADES
          : [...ELEMENTARY_GRADES, ...HIGHSCHOOL_GRADES];
    setSelectedGrades((prev) => prev.filter((g) => nextAvailable.includes(g)));
    setStep(2);
  };

  const toggleGrade = (grade: number) => {
    setSelectedGrades((prev) =>
      prev.includes(grade) ? prev.filter((g) => g !== grade) : [...prev, grade].sort((a, b) => a - b),
    );
  };

  const handleSelectAll = () => {
    if (selectedGrades.length === availableGrades.length) {
      setSelectedGrades([]);
    } else {
      setSelectedGrades([...availableGrades]);
    }
  };

  const handleSave = async () => {
    if (selectedGrades.length === 0 || saving) return;
    setSaving(true);
    try {
      await updateSettings({
        gradeLevelConfig: {
          level: band,
          selectedGrades: [...selectedGrades].sort((a, b) => a - b),
          onboardingCompletedAt: new Date().toISOString(),
        },
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="grade-onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#111114]">
        <div className="bg-gradient-to-r from-[#0038A8] to-[#0284c7] px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-100">
                2026 Revised K-12 Setup • Step {step} of 2
              </p>
              <h2 id="grade-onboarding-title" className="text-lg font-bold">
                {step === 1 ? 'Which level do you teach?' : 'Select your specific grade level(s)'}
              </h2>
            </div>
          </div>
        </div>

        <div className="space-y-5 p-6">
          {step === 1 ? (
            <>
              <p className="text-sm text-slate-600 dark:text-zinc-300">
                GuroHelper will tailor your class creation, automatic assessment presets, and
                Revised K-12 (MATATAG 2026) curriculum to the grade levels you teach. You can
                update this anytime in Settings.
              </p>

              <div className="grid gap-3">
                <button
                  type="button"
                  onClick={() => handleChooseBand('elementary')}
                  className="flex items-center justify-between rounded-xl border-2 border-slate-200 p-4 text-left transition hover:border-[#0038A8] hover:bg-sky-50/50 dark:border-white/10 dark:hover:border-sky-400 dark:hover:bg-sky-500/10"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-100 text-[#0038A8] dark:bg-sky-500/20 dark:text-sky-300">
                      <School className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">Elementary</p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">Grades 1 to 6</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#0038A8] dark:text-sky-400">
                    Choose →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleChooseBand('highschool')}
                  className="flex items-center justify-between rounded-xl border-2 border-slate-200 p-4 text-left transition hover:border-[#0038A8] hover:bg-sky-50/50 dark:border-white/10 dark:hover:border-sky-400 dark:hover:bg-sky-500/10"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      <GraduationCap className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Junior High School
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">Grades 7 to 10</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#0038A8] dark:text-sky-400">
                    Choose →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleChooseBand('both')}
                  className="flex items-center justify-between rounded-xl border-2 border-slate-200 p-4 text-left transition hover:border-[#0038A8] hover:bg-sky-50/50 dark:border-white/10 dark:hover:border-sky-400 dark:hover:bg-sky-500/10"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                      <GraduationCap className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        Both Elementary &amp; High School
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">Grades 1 to 10</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#0038A8] dark:text-sky-400">
                    Choose →
                  </span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-600 dark:text-zinc-300">
                  Pick one or more grades you handle:
                </p>
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-xs font-semibold text-[#0038A8] hover:underline dark:text-sky-400"
                >
                  {selectedGrades.length === availableGrades.length ? 'Clear all' : 'Select all'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {availableGrades.map((grade) => {
                  const active = selectedGrades.includes(grade);
                  return (
                    <button
                      key={grade}
                      type="button"
                      onClick={() => toggleGrade(grade)}
                      className={`flex items-center justify-between rounded-xl border-2 px-3.5 py-3 text-sm font-semibold transition ${
                        active
                          ? 'border-[#0038A8] bg-[#0038A8]/10 text-[#0038A8] dark:border-sky-400 dark:bg-sky-400/15 dark:text-sky-300'
                          : 'border-slate-200 text-slate-700 hover:border-slate-300 dark:border-white/10 dark:text-zinc-200'
                      }`}
                    >
                      <span>Grade {grade}</span>
                      {active && <Check className="h-4 w-4" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/5"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  disabled={selectedGrades.length === 0 || saving}
                  onClick={handleSave}
                  className="rounded-xl bg-[#0038A8] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#002d87] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  {saving ? 'Saving...' : `Continue (${selectedGrades.length} selected)`}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
