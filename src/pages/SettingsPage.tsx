import React, { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  FileText,
  HelpCircle,
  Moon,
  Plus,
  RotateCcw,
  Scale,
  Shield,
  Sliders,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { clearAllLocalData, db } from '../db/database';
import {
  createGradingProfile,
  saveSchoolProfile,
  softDeleteGradingProfile,
  updateGradingProfile,
  updateSettings,
} from '../db/repositories';
import {
  downloadJsonBackup,
  parseAndValidateBackup,
  restoreBackup,
  type BackupSummary,
  type GuroHelperBackup,
  type RestoreMode,
} from '../lib/export';
import { DEPED_TRANSMUTATION_TABLE } from '../lib/grading';
import {
  EULA_SECTIONS,
  NON_AFFILIATION_DISCLAIMER,
  OPEN_SOURCE_LICENSES,
  PRIVACY_POLICY_SECTIONS,
} from '../content/legal';
import { GuideToggleButton, PageGuide } from '../components/PageGuide';
import {
  CustomFormulaEditor,
  type CustomFormulaEditorValue,
} from '../components/CustomFormulaEditor';
import type { GradingProfile, ThemeMode } from '../types/models';

type SettingsTab = 'school' | 'formulas' | 'display' | 'legal';
type LegalSubTab = 'eula' | 'privacy' | 'licenses';

const DEFAULT_SCHOOL_YEAR = '2025-2026';

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('school');

  const appSettings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const schoolProfile = useLiveQuery(
    () => db.schoolProfiles.filter((p) => p.deletedAt === null).first(),
    []
  );
  const gradingProfiles = useLiveQuery(
    () => db.gradingProfiles.filter((p) => p.deletedAt === null).toArray(),
    []
  );
  const classes = useLiveQuery(
    () => db.classes.filter((c) => c.deletedAt === null).toArray(),
    []
  );

  // School Profile form state
  const [region, setRegion] = useState('');
  const [division, setDivision] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [schoolYear, setSchoolYear] = useState(DEFAULT_SCHOOL_YEAR);
  const [teacherName, setTeacherName] = useState('');
  const [schoolSaving, setSchoolSaving] = useState(false);
  const [schoolSavedMsg, setSchoolSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (schoolProfile) {
      setRegion(schoolProfile.region ?? '');
      setDivision(schoolProfile.division ?? '');
      setSchoolName(schoolProfile.schoolName ?? '');
      setSchoolId(schoolProfile.schoolId ?? '');
      setSchoolYear(schoolProfile.schoolYear || DEFAULT_SCHOOL_YEAR);
      setTeacherName(schoolProfile.teacherName ?? '');
    }
  }, [schoolProfile]);

  // Grading Formulas state
  const [editorState, setEditorState] = useState<{
    open: boolean;
    initialProfile: Partial<GradingProfile> | null;
    editingId: string | null;
  }>({ open: false, initialProfile: null, editingId: null });
  const [showTransmutationTable, setShowTransmutationTable] = useState(false);
  const [formulaNotice, setFormulaNotice] = useState<string | null>(null);

  // Accessibility feedback
  const [guidesResetMsg, setGuidesResetMsg] = useState<string | null>(null);

  // Legal & Data state
  const [legalSubTab, setLegalSubTab] = useState<LegalSubTab>('eula');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingData, setDeletingData] = useState(false);
  const [deletedBanner, setDeletedBanner] = useState(false);

  // Backup & Restore state
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    filename: string;
    backup: GuroHelperBackup;
    summary: BackupSummary;
  } | null>(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [restoringBackup, setRestoringBackup] = useState(false);

  const presets = (gradingProfiles ?? []).filter((p) => p.isPreset);
  const customProfiles = (gradingProfiles ?? []).filter((p) => !p.isPreset);
  const currentTheme: ThemeMode = appSettings?.theme ?? 'light';

  const handleSaveSchoolProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSchoolSaving(true);
    setSchoolSavedMsg(null);
    try {
      await saveSchoolProfile({
        region: region.trim(),
        division: division.trim(),
        schoolName: schoolName.trim(),
        schoolId: schoolId.trim(),
        schoolYear: schoolYear.trim() || DEFAULT_SCHOOL_YEAR,
        teacherName: teacherName.trim(),
      });
      setSchoolSavedMsg('School profile saved locally.');
      setTimeout(() => setSchoolSavedMsg(null), 3500);
    } finally {
      setSchoolSaving(false);
    }
  };

  const handleSaveFormula = async (value: CustomFormulaEditorValue) => {
    if (editorState.editingId) {
      await updateGradingProfile(editorState.editingId, {
        name: value.name,
        mode: value.mode,
        categories: value.categories,
        formulaExpression: value.formulaExpression,
        transmutationMode: value.transmutationMode,
        customBrackets: value.customBrackets,
        passingGrade: value.passingGrade,
      });
      setFormulaNotice(`Updated "${value.name}".`);
    } else {
      await createGradingProfile({
        name: value.name,
        isPreset: false,
        mode: value.mode,
        categories: value.categories,
        formulaExpression: value.formulaExpression,
        transmutationMode: value.transmutationMode,
        customBrackets: value.customBrackets,
        passingGrade: value.passingGrade,
      });
      setFormulaNotice(`Created "${value.name}".`);
    }
    setEditorState({ open: false, initialProfile: null, editingId: null });
    setTimeout(() => setFormulaNotice(null), 4000);
  };

  const handleDeleteCustomProfile = async (profile: GradingProfile) => {
    const inUseCount = (classes ?? []).filter(
      (c) => c.gradingProfileId === profile.id
    ).length;
    if (inUseCount > 0) {
      setFormulaNotice(
        `Cannot delete "${profile.name}" because ${inUseCount} active class(es) currently use it. Switch those classes to another formula first.`
      );
      return;
    }
    await softDeleteGradingProfile(profile.id);
    setFormulaNotice(`Deleted "${profile.name}".`);
    setTimeout(() => setFormulaNotice(null), 3500);
  };

  const handleSelectTheme = async (nextTheme: ThemeMode) => {
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');
    await updateSettings({ theme: nextTheme });
  };

  const handleToggleLargeText = async () => {
    const next = !(appSettings?.largeText ?? false);
    document.documentElement.classList.toggle('large-text', next);
    await updateSettings({ largeText: next });
  };

  const handleResetGuides = async () => {
    await updateSettings({ dismissedGuides: [] });
    setGuidesResetMsg('All hidden page guides have been restored.');
    setTimeout(() => setGuidesResetMsg(null), 3500);
  };

  const handleDeleteAllData = async () => {
    if (deleteConfirmText.trim() !== 'DELETE') return;
    setDeletingData(true);
    try {
      await clearAllLocalData();
      setRegion('');
      setDivision('');
      setSchoolName('');
      setSchoolId('');
      setSchoolYear(DEFAULT_SCHOOL_YEAR);
      setTeacherName('');
      setDeleteModalOpen(false);
      setDeleteConfirmText('');
      setDeletedBanner(true);
      document.documentElement.classList.remove('large-text');
      document.documentElement.classList.remove('dark');
    } finally {
      setDeletingData(false);
    }
  };

  const handleExportBackup = async () => {
    if (exportingBackup) return;
    setExportingBackup(true);
    setBackupNotice(null);
    try {
      const { filename } = await downloadJsonBackup();
      setBackupNotice({
        type: 'success',
        message: `Backup saved as ${filename}. Keep it in a safe folder or drive.`,
      });
      setTimeout(() => setBackupNotice(null), 5000);
    } catch (err) {
      setBackupNotice({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to export JSON backup.',
      });
    } finally {
      setExportingBackup(false);
    }
  };

  const handleBackupFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupNotice(null);
    try {
      const text = await file.text();
      const validation = parseAndValidateBackup(text);
      if (!validation.ok) {
        setBackupNotice({ type: 'error', message: validation.error });
        return;
      }
      setRestoreMode('merge');
      setPendingRestore({
        filename: file.name,
        backup: validation.backup,
        summary: validation.summary,
      });
    } catch {
      setBackupNotice({
        type: 'error',
        message: 'Could not read the selected backup file.',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || restoringBackup) return;
    setRestoringBackup(true);
    setBackupNotice(null);
    try {
      const result = await restoreBackup(pendingRestore.backup, restoreMode);
      const nextDark = (result.restoredSettings.theme ?? 'light') === 'dark';
      document.documentElement.classList.toggle('dark', nextDark);
      document.documentElement.classList.toggle(
        'large-text',
        Boolean(result.restoredSettings.largeText)
      );
      setPendingRestore(null);
      setDeletedBanner(false);
      setBackupNotice({
        type: 'success',
        message: `Restore complete (${
          result.mode === 'replace' ? 'Replaced local data' : 'Merged with existing data'
        }): ${result.classes} class(es), ${result.students} learner(s), ${result.assessments} assessment(s), and ${result.submissions} score(s) active.`,
      });
    } catch (err) {
      setBackupNotice({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to restore backup data.',
      });
    } finally {
      setRestoringBackup(false);
    }
  };

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'school', label: 'School Profile', icon: Building2 },
    { id: 'formulas', label: 'Grading Formulas', icon: Calculator },
    { id: 'display', label: 'Display & Accessibility', icon: Sliders },
    { id: 'legal', label: 'Legal, Privacy & Data', icon: Shield },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5]">
            Grading &amp; Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Configure school header details, DepEd or custom grading formulas, readability, and privacy controls.
          </p>
        </div>
        <GuideToggleButton pageId="settings" />
      </header>

      <PageGuide
        pageId="settings"
        title="How Grading & Settings works"
        steps={[
          'Fill in your School Profile once so your school name, ID, and teacher name appear on your DepEd .xlsx exports.',
          'Review the built-in DepEd Grades 1–10 presets or clone one to build your own custom grading formula.',
          'Adjust Light/Dark theme, Larger Text readability, or manage your local-first data and legal notices anytime.',
        ]}
      />

      {deletedBanner && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50 p-4 text-sm text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>
            All local classes, students, assessments, and custom formulas have been permanently erased and reset to defaults.
          </span>
        </div>
      )}

      {/* 4 Clean Tabs */}
      <nav
        aria-label="Settings sections"
        className="flex flex-wrap gap-2 border-b border-slate-200/60 pb-3 dark:border-white/[0.06]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE]'
                  : 'border border-slate-200/75 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#18181B]/95 dark:text-zinc-200 dark:hover:bg-white/[0.06]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: School Profile */}
      {activeTab === 'school' && (
        <section className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-6">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
              School &amp; Teacher Profile
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
              Used for your Home greeting and DepEd-compatible class record headers. Stored locally on your device.
            </p>
          </div>

          <form onSubmit={handleSaveSchoolProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300">
                  Region
                </label>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="e.g., Region IV-A (CALABARZON)"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300">
                  Division
                </label>
                <input
                  type="text"
                  value={division}
                  onChange={(e) => setDivision(e.target.value)}
                  placeholder="e.g., Division of Laguna"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300">
                  School Name
                </label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="e.g., San Jose National High School"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300">
                  School ID
                </label>
                <input
                  type="text"
                  value={schoolId}
                  onChange={(e) => setSchoolId(e.target.value)}
                  placeholder="e.g., 301234"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3.5 py-2 text-sm tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300">
                  School Year
                </label>
                <input
                  type="text"
                  value={schoolYear}
                  onChange={(e) => setSchoolYear(e.target.value)}
                  placeholder="e.g., 2025-2026"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3.5 py-2 text-sm tabular-nums text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300">
                  Teacher Name
                </label>
                <input
                  type="text"
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  placeholder="e.g., Maria Clara Santos"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={schoolSaving}
                className="min-h-[44px] rounded-xl bg-[#0038A8] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
              >
                {schoolSaving ? 'Saving...' : 'Save School Profile'}
              </button>
              {schoolSavedMsg && (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#15803D] dark:text-[#10B981]">
                  <CheckCircle2 className="h-4 w-4" />
                  {schoolSavedMsg}
                </span>
              )}
            </div>
          </form>
        </section>
      )}

      {/* TAB 2: Grading Formulas */}
      {activeTab === 'formulas' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                DepEd Presets &amp; Custom Grading Formulas
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
                Use official DepEd Order No. 8, s. 2015 Grades 1–10 presets or create your own formula.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setEditorState({
                  open: true,
                  initialProfile: null,
                  editingId: null,
                })
              }
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
            >
              <Plus className="h-4 w-4" />
              Create Custom Formula
            </button>
          </div>

          {formulaNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-blue-200/80 bg-[#EFF6FF] px-4 py-3 text-sm font-medium text-[#0F2B5B] dark:border-[#38BDF8]/25 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8]">
              <CheckCircle2 className="h-4 w-4 text-[#0038A8] dark:text-[#38BDF8]" />
              <span>{formulaNotice}</span>
            </div>
          )}

          {/* DepEd Presets */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
              DepEd Grades 1–10 Official Presets (DO 8, s. 2015)
            </h3>
            <div className="grid gap-4 md:grid-cols-3">
              {presets.map((preset) => (
                <div
                  key={preset.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                        {preset.name}
                      </h4>
                      <span className="shrink-0 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                        Preset
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
                      Passing Grade: <strong className="tabular-nums text-slate-700 dark:text-zinc-200">{preset.passingGrade}</strong> · DepEd Transmutation
                    </p>
                    <div className="mt-3 space-y-1.5">
                      {preset.categories.map((cat) => (
                        <div
                          key={cat.id}
                          className="flex items-center justify-between rounded-lg border border-transparent bg-slate-50 px-3 py-1.5 text-xs dark:border-white/[0.05] dark:bg-white/[0.03]"
                        >
                          <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-zinc-300">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            {cat.name} ({cat.code})
                          </span>
                          <span className="font-semibold tabular-nums text-slate-900 dark:text-[#F4F4F5]">
                            {cat.weight}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditorState({
                        open: true,
                        initialProfile: preset,
                        editingId: null,
                      })
                    }
                    className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#0038A8]/30 bg-[#EFF6FF] px-3 py-2 text-xs font-semibold text-[#0038A8] transition hover:bg-blue-100 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Clone &amp; Customize
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* User Custom Profiles */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
              Your Custom Formulas ({customProfiles.length})
            </h3>
            {customProfiles.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300/75 bg-white p-6 text-center text-sm text-slate-600 dark:border-white/[0.09] dark:bg-[#18181B]/95 dark:text-[#A1A1AA]">
                No custom formulas yet. Click <strong>+ Create Custom Formula</strong> or clone any DepEd preset above.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {customProfiles.map((profile) => (
                  <div
                    key={profile.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F5]">
                          {profile.name}
                        </h4>
                        <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#D97706] dark:bg-amber-500/15 dark:text-[#F59E0B]">
                          {profile.mode === 'weighted'
                            ? 'Weighted'
                            : profile.mode === 'points'
                              ? 'Total Points'
                              : 'Expression'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
                        Transmutation:{' '}
                        <strong className="text-slate-700 dark:text-zinc-200">
                          {profile.transmutationMode === 'deped'
                            ? 'DepEd Table'
                            : profile.transmutationMode === 'none'
                              ? 'Direct %'
                              : 'Custom Brackets'}
                        </strong>{' '}
                        · Passing:{' '}
                        <strong className="tabular-nums text-slate-700 dark:text-zinc-200">
                          {profile.passingGrade}
                        </strong>
                      </p>
                      {profile.mode === 'expression' && profile.formulaExpression && (
                        <div className="mt-2 rounded-lg bg-slate-900 px-3 py-1.5 font-mono text-xs text-blue-100 dark:border dark:border-white/[0.06] dark:bg-[#111114]">
                          {profile.formulaExpression}
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {profile.categories.map((cat) => (
                          <span
                            key={cat.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/75 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-white/[0.07] dark:bg-white/[0.04] dark:text-zinc-300"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            {cat.code}
                            {profile.mode === 'weighted' ? ` ${cat.weight}%` : ''}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/60 pt-3 dark:border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() =>
                          setEditorState({
                            open: true,
                            initialProfile: profile,
                            editingId: profile.id,
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200/75 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditorState({
                            open: true,
                            initialProfile: profile,
                            editingId: null,
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200/75 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Clone
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomProfile(profile)}
                        className="ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200/80 bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#CE1126] hover:bg-red-100 dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171] dark:hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Collapsible DepEd Order No. 8, s. 2015 Transmutation Table Viewer */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
            <button
              type="button"
              onClick={() => setShowTransmutationTable((prev) => !prev)}
              className="flex min-h-[52px] w-full items-center justify-between px-5 py-3.5 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.03]"
            >
              <div>
                <div className="text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                  DepEd Order No. 8, s. 2015 Transmutation Table (Reference)
                </div>
                <div className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                  41 brackets converting Initial Grade (0.00–100.00) to Transmuted Grade (60–100).
                </div>
              </div>
              {showTransmutationTable ? (
                <ChevronUp className="h-5 w-5 text-slate-500 dark:text-[#A1A1AA]" />
              ) : (
                <ChevronDown className="h-5 w-5 text-slate-500 dark:text-[#A1A1AA]" />
              )}
            </button>

            {showTransmutationTable && (
              <div className="border-t border-slate-200/60 p-5 dark:border-white/[0.06]">
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {DEPED_TRANSMUTATION_TABLE.map((row) => {
                    const failing = row.transmuted < 75;
                    return (
                      <div
                        key={row.transmuted}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs tabular-nums ${
                          failing
                            ? 'border-red-200/80 bg-[#FEF2F2] text-[#CE1126] dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171]'
                            : 'border-slate-200/60 bg-slate-50 text-slate-800 dark:border-white/[0.06] dark:bg-[#111114]/90 dark:text-zinc-200'
                        }`}
                      >
                        <span className="font-medium">
                          {row.min.toFixed(2)} – {row.max.toFixed(2)}
                        </span>
                        <span className="rounded-md bg-white px-2 py-0.5 font-bold shadow-2xs dark:bg-white/[0.06]">
                          {row.transmuted}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Display & Accessibility */}
      {activeTab === 'display' && (
        <section className="space-y-5 rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-6">
          <div>
            <h2 className="text-lg font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
              Display &amp; Accessibility
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
              Choose your light/dark appearance, adjust text sizing, and restore helpful onboarding guides.
            </p>
          </div>

          {/* Theme / Appearance Selector */}
          <div className="space-y-3 rounded-xl border border-slate-200/60 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-[#111114]/90">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                Theme / Appearance
              </h3>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Switch between Calm Institutional Light Mode and iBU Portal–inspired Zinc Dark Mode.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleSelectTheme('light')}
                aria-pressed={currentTheme === 'light'}
                className={`flex min-h-[68px] items-center gap-3.5 rounded-xl border p-3.5 text-left transition ${
                  currentTheme === 'light'
                    ? 'border-[#0038A8] bg-white ring-2 ring-[#0038A8]/25 dark:border-[#F59E0B] dark:bg-[#18181B] dark:ring-[#F59E0B]/30'
                    : 'border-slate-200/75 bg-white/80 hover:border-slate-300 hover:bg-white dark:border-white/[0.06] dark:bg-white/[0.03] dark:hover:border-white/[0.12] dark:hover:bg-white/[0.06]'
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    currentTheme === 'light'
                      ? 'bg-[#EFF6FF] text-[#0038A8]'
                      : 'bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-zinc-300'
                  }`}
                >
                  <Sun className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                      Light Mode
                    </span>
                    {currentTheme === 'light' && (
                      <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#0038A8]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                    Bright slate canvas with crisp DepEd Navy &amp; Royal Blue accents.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void handleSelectTheme('dark')}
                aria-pressed={currentTheme === 'dark'}
                className={`flex min-h-[68px] items-center gap-3.5 rounded-xl border p-3.5 text-left transition ${
                  currentTheme === 'dark'
                    ? 'border-[#0038A8] bg-[#18181B] ring-2 ring-[#F59E0B]/40 dark:border-[#F59E0B] dark:bg-[#18181B]'
                    : 'border-slate-200/75 bg-white/80 hover:border-slate-300 hover:bg-white dark:border-white/[0.06] dark:bg-white/[0.03] dark:hover:border-white/[0.12] dark:hover:bg-white/[0.06]'
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    currentTheme === 'dark'
                      ? 'bg-amber-500/20 text-[#F59E0B]'
                      : 'bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-zinc-300'
                  }`}
                >
                  <Moon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-semibold ${
                        currentTheme === 'dark'
                          ? 'text-[#F4F4F5]'
                          : 'text-slate-900 dark:text-[#F4F4F5]'
                      }`}
                    >
                      Dark Mode
                    </span>
                    {currentTheme === 'dark' && (
                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-[#F59E0B]">
                        Active
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-0.5 text-xs ${
                      currentTheme === 'dark'
                        ? 'text-[#A1A1AA]'
                        : 'text-slate-600 dark:text-[#A1A1AA]'
                    }`}
                  >
                    iBU Portal–inspired deep Zinc dark mode with softly blended borders.
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-xl border border-slate-200/60 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-[#111114]/90 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                <Eye className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                  Larger Text Mode
                </div>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                  Increases base font size across all tables, forms, and buttons from 16px to 18px.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(appSettings?.largeText)}
              onClick={handleToggleLargeText}
              className={`inline-flex min-h-[44px] min-w-[112px] items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold transition ${
                appSettings?.largeText
                  ? 'bg-[#0038A8] text-white dark:bg-[#009BDE]'
                  : 'border border-slate-300/75 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]'
              }`}
            >
              {appSettings?.largeText ? 'Enabled (18px)' : 'Standard (16px)'}
            </button>
          </div>

          <div className="flex flex-col gap-4 rounded-xl border border-slate-200/60 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-[#111114]/90 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                <HelpCircle className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                  Reset Hidden Page Guides
                </div>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                  Currently hidden guides:{' '}
                  <strong className="tabular-nums text-slate-800 dark:text-zinc-200">
                    {appSettings?.dismissedGuides?.length ?? 0}
                  </strong>
                  . Restore the &ldquo;How this page works&rdquo; 3-step banners on every page.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetGuides}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-[#0038A8] bg-white px-4 py-2 text-sm font-semibold text-[#0038A8] transition hover:bg-[#EFF6FF] dark:border-[#38BDF8]/40 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Hidden Page Guides
            </button>
          </div>

          {guidesResetMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]">
              <CheckCircle2 className="h-4 w-4" />
              <span>{guidesResetMsg}</span>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Legal, Privacy & Data */}
      {activeTab === 'legal' && (
        <div className="space-y-6">
          {/* Non-affiliation disclaimer */}
          <div className="rounded-2xl border border-blue-200/80 bg-[#EFF6FF] p-5 dark:border-[#38BDF8]/20 dark:bg-[#38BDF8]/[0.06]">
            <div className="flex items-start gap-3">
              <Scale className="mt-0.5 h-5 w-5 shrink-0 text-[#0038A8] dark:text-[#38BDF8]" />
              <div>
                <h2 className="text-sm font-semibold text-[#0F2B5B] dark:text-[#38BDF8]">
                  Independent Teacher Tool Disclaimer
                </h2>
                <p className="mt-1 text-sm text-slate-700 dark:text-zinc-300">
                  {NON_AFFILIATION_DISCLAIMER}
                </p>
              </div>
            </div>
          </div>

          {/* Local Backup & Restore (.json) */}
          <section className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                  <Database className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                    Local Backup &amp; Restore (.json)
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
                    Save a complete offline copy of your school profile, classes, learners, scores, and custom formulas, or restore a backup onto another browser or device.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={exportingBackup}
                  onClick={() => void handleExportBackup()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {exportingBackup ? 'Exporting...' : 'Export Full Backup (.json)'}
                </button>

                <button
                  type="button"
                  onClick={() => backupFileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300/75 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Restore from Backup (.json)
                </button>

                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleBackupFileSelected(e)}
                  className="hidden"
                  aria-label="Choose GuroHelper JSON backup file"
                />
              </div>
            </div>

            {backupNotice && (
              <div
                className={`mt-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
                  backupNotice.type === 'success'
                    ? 'border-emerald-200/80 bg-emerald-50 text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]'
                    : 'border-red-200/80 bg-[#FEF2F2] text-[#CE1126] dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171]'
                }`}
              >
                {backupNotice.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{backupNotice.message}</span>
              </div>
            )}
          </section>

          {/* Tabbed EULA / Privacy / Licenses */}
          <section className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-6">
            <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-200/60 pb-3 dark:border-white/[0.06]">
              {[
                { id: 'eula' as const, label: 'Terms of Use (EULA)', icon: FileText },
                { id: 'privacy' as const, label: 'Privacy Policy (RA 10173)', icon: Shield },
                { id: 'licenses' as const, label: 'Open-Source Licenses', icon: Scale },
              ].map((sub) => {
                const Icon = sub.icon;
                const active = legalSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setLegalSubTab(sub.id)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-[#0F2B5B] text-white dark:bg-[#009BDE]'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {sub.label}
                  </button>
                );
              })}
            </div>

            {legalSubTab === 'eula' && (
              <div className="space-y-4">
                {EULA_SECTIONS.map((sec) => (
                  <div
                    key={sec.title}
                    className="rounded-xl border border-slate-200/60 bg-slate-50/70 p-4 dark:border-white/[0.06] dark:bg-[#111114]/90"
                  >
                    <h3 className="text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                      {sec.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
                      {sec.body}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {legalSubTab === 'privacy' && (
              <div className="space-y-4">
                {PRIVACY_POLICY_SECTIONS.map((sec) => (
                  <div
                    key={sec.title}
                    className="rounded-xl border border-slate-200/60 bg-slate-50/70 p-4 dark:border-white/[0.06] dark:bg-[#111114]/90"
                  >
                    <h3 className="text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                      {sec.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
                      {sec.body}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {legalSubTab === 'licenses' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/60 text-xs uppercase text-slate-500 dark:border-white/[0.06] dark:text-[#A1A1AA]">
                      <th className="py-2.5 pr-4">Package</th>
                      <th className="py-2.5 pr-4">Version</th>
                      <th className="py-2.5 pr-4">License</th>
                      <th className="py-2.5">Purpose</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                    {OPEN_SOURCE_LICENSES.map((pkg) => (
                      <tr key={pkg.name}>
                        <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-[#F4F4F5]">
                          {pkg.name}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums text-slate-600 dark:text-[#A1A1AA]">
                          {pkg.version}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#15803D] dark:bg-emerald-500/15 dark:text-[#10B981]">
                            {pkg.license}
                          </span>
                        </td>
                        <td className="py-2.5 text-slate-600 dark:text-zinc-300">
                          {pkg.purpose}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Danger Zone: Delete All Local Data */}
          <section className="rounded-2xl border border-[#CE1126]/30 bg-[#FEF2F2] p-5 dark:border-red-500/25 dark:bg-red-500/[0.07] sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#CE1126] dark:text-[#F87171]" />
                <div>
                  <h2 className="text-base font-semibold text-[#CE1126] dark:text-[#F87171]">
                    Danger Zone — Delete All Local Data
                  </h2>
                  <p className="mt-1 text-sm text-slate-700 dark:text-zinc-300">
                    Permanently erases all classes, student rosters, LRNs, assessment scores, custom formulas, and school profile from this browser&apos;s IndexedDB storage. This cannot be undone.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmText('');
                  setDeleteModalOpen(true);
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#CE1126] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-red-800"
              >
                <Trash2 className="h-4 w-4" />
                Delete All Local Data
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Custom Formula Editor Modal */}
      {editorState.open && (
        <CustomFormulaEditor
          initialProfile={editorState.initialProfile}
          isEditingExisting={Boolean(editorState.editingId)}
          onSave={handleSaveFormula}
          onCancel={() =>
            setEditorState({ open: false, initialProfile: null, editingId: null })
          }
        />
      )}

      {/* Delete All Local Data Confirmation Modal */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px] dark:bg-black/75">
          <div className="w-full max-w-md rounded-2xl border border-slate-200/65 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
            <div className="flex items-center gap-3 text-[#CE1126] dark:text-[#F87171]">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h3 className="text-lg font-bold">Delete All Local Data?</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
              This will permanently delete all school details, classes, student names, LRNs, scores, and custom formulas stored on this device.
            </p>
            <p className="mt-3 text-sm font-medium text-slate-800 dark:text-zinc-200">
              Type{' '}
              <code className="rounded bg-red-50 px-1.5 py-0.5 font-bold text-[#CE1126] dark:bg-red-500/15 dark:text-[#F87171]">
                DELETE
              </code>{' '}
              below to confirm:
            </p>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE"
              autoFocus
              className="mt-2 min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-[#CE1126] focus:outline-none focus:ring-2 focus:ring-[#CE1126]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5]"
            />
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-300/75 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText.trim() !== 'DELETE' || deletingData}
                onClick={handleDeleteAllData}
                className="min-h-[44px] rounded-xl bg-[#CE1126] px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {deletingData ? 'Deleting...' : 'Permanently Delete All'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore Backup Preview & Mode Confirmation Modal */}
      {pendingRestore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px] dark:bg-black/75">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200/65 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
            <div className="flex items-center gap-3 text-[#0F2B5B] dark:text-[#F4F4F5]">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                <Database className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-bold">Restore Backup Preview</h3>
                <p className="truncate text-xs text-slate-500 dark:text-[#A1A1AA]">
                  {pendingRestore.filename} · Exported{' '}
                  {new Date(pendingRestore.summary.exportedAt).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-slate-200/60 bg-slate-50 p-3.5 text-center dark:border-white/[0.06] dark:bg-[#111114]/90">
              <div>
                <div className="text-lg font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                  {pendingRestore.summary.classes}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">Classes</div>
              </div>
              <div>
                <div className="text-lg font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                  {pendingRestore.summary.students}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">Learners</div>
              </div>
              <div>
                <div className="text-lg font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                  {pendingRestore.summary.assessments}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">Assessments</div>
              </div>
              <div>
                <div className="text-lg font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                  {pendingRestore.summary.submissions}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">Scores</div>
              </div>
              <div>
                <div className="text-lg font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                  {pendingRestore.summary.customGradingProfiles}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                  Custom Formulas
                </div>
              </div>
              <div>
                <div className="text-lg font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                  {pendingRestore.summary.schoolProfiles}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                  School Profile
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#A1A1AA]">
                Choose Restore Mode
              </div>

              <button
                type="button"
                onClick={() => setRestoreMode('merge')}
                className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                  restoreMode === 'merge'
                    ? 'border-[#0038A8] bg-[#EFF6FF]/60 ring-2 ring-[#0038A8]/20 dark:border-[#F59E0B] dark:bg-amber-500/10 dark:ring-[#F59E0B]/25'
                    : 'border-slate-200/60 bg-white hover:bg-slate-50 dark:border-white/[0.06] dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                      Merge with Existing Data
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-[#15803D] dark:bg-emerald-500/15 dark:text-[#10B981]">
                      Recommended
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                    Adds classes, learners, and scores from the backup and updates matching IDs while keeping your other local records intact.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRestoreMode('replace')}
                className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                  restoreMode === 'replace'
                    ? 'border-[#CE1126] bg-[#FEF2F2] ring-2 ring-[#CE1126]/20 dark:border-[#F87171]/60 dark:bg-red-500/10 dark:ring-red-500/25'
                    : 'border-slate-200/60 bg-white hover:bg-slate-50 dark:border-white/[0.06] dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#CE1126] dark:text-[#F87171]">
                      Replace All Local Data
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                    Erases current data on this device and replaces it completely with the contents of this backup file.
                  </p>
                </div>
              </button>
            </div>

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={restoringBackup}
                onClick={() => setPendingRestore(null)}
                className="min-h-[44px] rounded-xl border border-slate-300/75 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoringBackup}
                onClick={() => void handleConfirmRestore()}
                className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-60 ${
                  restoreMode === 'replace'
                    ? 'bg-[#CE1126] hover:bg-red-800'
                    : 'bg-[#0038A8] hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]'
                }`}
              >
                {restoringBackup
                  ? 'Restoring...'
                  : restoreMode === 'replace'
                    ? 'Replace & Restore'
                    : 'Merge & Restore'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SettingsPage;
