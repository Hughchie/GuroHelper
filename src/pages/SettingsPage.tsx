import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowUpRight,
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
  EyeOff,
  FileText,
  HelpCircle,
  KeyRound,
  Loader2,
  Moon,
  Plus,
  RotateCcw,
  Scale,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import { clearAllLocalData, createDefaultAiSettings, db } from '../db/database';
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
import { LEGAL_VERSION, NON_AFFILIATION_DISCLAIMER } from '../content/legal';
import { GuideToggleButton, PageGuide } from '../components/PageGuide';
import {
  LegalDocumentModal,
  type LegalDocumentType,
} from '../components/LegalDocumentModal';
import {
  CustomFormulaEditor,
  type CustomFormulaEditorValue,
} from '../components/CustomFormulaEditor';
import { GeminiApiKeyTutorial } from '../components/GeminiApiKeyTutorial';
import type { AiProvider, AiSettings, GradingProfile, ThemeMode } from '../types/models';
import {
  AI_PROVIDER_PRESETS,
  getAiDisabledReason,
  isAiReady,
  isLocalhostUrl,
  testAiConnection,
} from '../lib/ai';

type SettingsTab = 'school' | 'formulas' | 'display' | 'ai' | 'legal';

const DEFAULT_SCHOOL_YEAR = '2025-2026';

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const resolvedInitialTab: SettingsTab =
    requestedTab === 'school' ||
    requestedTab === 'formulas' ||
    requestedTab === 'display' ||
    requestedTab === 'ai' ||
    requestedTab === 'legal'
      ? requestedTab
      : 'school';

  const [activeTab, setActiveTab] = useState<SettingsTab>(resolvedInitialTab);

  useEffect(() => {
    if (
      requestedTab === 'school' ||
      requestedTab === 'formulas' ||
      requestedTab === 'display' ||
      requestedTab === 'ai' ||
      requestedTab === 'legal'
    ) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);

  const handleSelectTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    if (tab === 'ai') {
      setSearchParams({ tab: 'ai' }, { replace: true });
    } else if (searchParams.get('tab')) {
      setSearchParams({}, { replace: true });
    }
  };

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
  const [openLegalDoc, setOpenLegalDoc] = useState<LegalDocumentType | null>(null);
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

  // Optional AI (BYOK) state
  const aiErrorRef = useRef<HTMLDivElement | null>(null);
  const tutorialRef = useRef<HTMLDivElement | null>(null);
  const apiKeyInputRef = useRef<HTMLInputElement | null>(null);
  const [tutorialOpenOverride, setTutorialOpenOverride] = useState<boolean | null>(null);
  const [aiDraft, setAiDraft] = useState<AiSettings>(() => createDefaultAiSettings());
  const [showApiKey, setShowApiKey] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);
  const [aiTesting, setAiTesting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiTestStatus, setAiTestStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (appSettings) {
      setAiDraft({
        ...createDefaultAiSettings(),
        ...(appSettings.ai ?? {}),
      });
    }
  }, [appSettings]);

  const scrollAiErrorIntoView = () => {
    requestAnimationFrame(() => {
      aiErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const presets = (gradingProfiles ?? []).filter((p) => p.isPreset);
  const customProfiles = (gradingProfiles ?? []).filter((p) => !p.isPreset);
  const currentTheme: ThemeMode = appSettings?.theme ?? 'dark';
  const isTutorialOpen = tutorialOpenOverride ?? !aiDraft.apiKey.trim();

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
      document.documentElement.classList.add('dark');
    } finally {
      setDeletingData(false);
    }
  };

  const handleExportBackup = async () => {
    if (exportingBackup) return;
    setExportingBackup(true);
    setBackupNotice(null);
    try {
      const { filename, status } = await downloadJsonBackup();
      if (status === 'cancelled') return;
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
      const nextDark = (result.restoredSettings.theme ?? 'dark') === 'dark';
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

  const handleSelectAiProvider = (provider: AiProvider) => {
    const preset = AI_PROVIDER_PRESETS[provider];
    setAiError(null);
    setAiTestStatus(null);
    setAiDraft((prev) => ({
      ...prev,
      provider,
      model: preset.defaultModel,
      customBaseUrl:
        provider === 'openai_compatible'
          ? prev.customBaseUrl.trim() || preset.defaultBaseUrl
          : prev.customBaseUrl,
    }));
  };

  const handleToggleAiConsent = (checked: boolean) => {
    setAiError(null);
    setAiNotice(null);
    setAiDraft((prev) => ({
      ...prev,
      consentAcceptedAt: checked ? prev.consentAcceptedAt ?? new Date().toISOString() : null,
      enabled: checked ? prev.enabled : false,
    }));
  };

  const validateAiDraftForActiveUse = (draft: AiSettings): string | null => {
    if (draft.enabled && !draft.consentAcceptedAt) {
      return 'Please accept the RA 10173 AI Privacy & Verification Notice before enabling Optional AI.';
    }
    if (draft.enabled) {
      if (!draft.model.trim()) {
        return 'Please specify an AI model name before saving active AI settings.';
      }
      if (draft.provider === 'openai_compatible') {
        if (!draft.customBaseUrl.trim()) {
          return 'Please enter a Base URL for your OpenAI-compatible provider (e.g. https://openrouter.ai/api/v1 or http://localhost:11434/v1).';
        }
        if (!isLocalhostUrl(draft.customBaseUrl) && !draft.apiKey.trim()) {
          return 'Please enter an API key for your external OpenAI-compatible provider.';
        }
      } else if (!draft.apiKey.trim()) {
        return `Please enter your ${AI_PROVIDER_PRESETS[draft.provider].label} API key before enabling AI.`;
      }
    }
    return null;
  };

  const handleSaveAiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiError(null);
    setAiNotice(null);
    setAiTestStatus(null);

    const trimmedDraft: AiSettings = {
      ...aiDraft,
      apiKey: aiDraft.apiKey.trim(),
      model: aiDraft.model.trim() || AI_PROVIDER_PRESETS[aiDraft.provider].defaultModel,
      customBaseUrl: aiDraft.customBaseUrl.trim(),
    };

    const validationError = validateAiDraftForActiveUse(trimmedDraft);
    if (validationError) {
      setAiError(validationError);
      scrollAiErrorIntoView();
      return;
    }

    setAiSaving(true);
    try {
      await updateSettings({ ai: trimmedDraft });
      setAiDraft(trimmedDraft);
      setAiNotice(
        isAiReady(trimmedDraft)
          ? `Saved! Optional BYOK AI is active (${AI_PROVIDER_PRESETS[trimmedDraft.provider].shortLabel} · ${trimmedDraft.model}).`
          : 'Saved. Optional AI remains turned off (100% offline mode).',
      );
      setTimeout(() => setAiNotice(null), 4500);
    } finally {
      setAiSaving(false);
    }
  };

  const handleTestAiConnection = async () => {
    setAiError(null);
    setAiNotice(null);
    setAiTestStatus(null);

    const candidate: AiSettings = {
      ...aiDraft,
      apiKey: aiDraft.apiKey.trim(),
      model: aiDraft.model.trim() || AI_PROVIDER_PRESETS[aiDraft.provider].defaultModel,
      customBaseUrl: aiDraft.customBaseUrl.trim(),
    };

    const reason = getAiDisabledReason(candidate);
    if (reason) {
      setAiError(reason);
      scrollAiErrorIntoView();
      return;
    }

    setAiTesting(true);
    try {
      const result = await testAiConnection(candidate);
      setAiTestStatus({ ok: result.ok, message: result.message });
    } finally {
      setAiTesting(false);
    }
  };

  const handleDisableAndWipeAiKey = async () => {
    const reset = createDefaultAiSettings();
    setAiError(null);
    setAiTestStatus(null);
    setAiDraft(reset);
    await updateSettings({ ai: reset });
    setAiNotice('Optional AI disabled and API key wiped from local device storage.');
    setTimeout(() => setAiNotice(null), 4500);
  };

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'school', label: 'School Profile', icon: Building2 },
    { id: 'formulas', label: 'Grading Formulas', icon: Calculator },
    { id: 'display', label: 'Display & Accessibility', icon: Sliders },
    { id: 'ai', label: 'Optional AI (BYOK)', icon: Sparkles },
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
          'Review built-in DepEd Grades 1–10 presets or build your own custom grading formula.',
          'Adjust Display theme, Legal/Backups, or optionally connect your own Bring-Your-Own-Key (BYOK) AI provider.',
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
        className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto border-b border-slate-200/60 pb-3 sm:flex-wrap dark:border-white/[0.06]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition ${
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
                Use official DepEd Order No. 015, s. 2026 Grades 1–10 presets or create your own formula.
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
              DepEd Grades 1–10 Official Presets (DO 015, s. 2026)
            </h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {presets.map((preset) => (
                <div
                  key={preset.id}
                  className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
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
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {customProfiles.map((profile) => (
                  <div
                    key={profile.id}
                    className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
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
                            ? 'DO 015 Adjusted Table'
                            : profile.transmutationMode === 'zero_based'
                              ? 'Zero-Based (Min 60)'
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
                        <div className="mt-2 overflow-x-auto break-all rounded-lg bg-slate-900 px-3 py-1.5 font-mono text-xs text-blue-100 dark:border dark:border-white/[0.06] dark:bg-[#111114]">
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

          {/* Collapsible DepEd Order No. 015, s. 2026 Transmutation Table Viewer */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
            <button
              type="button"
              onClick={() => setShowTransmutationTable((prev) => !prev)}
              className="flex min-h-[52px] w-full items-center justify-between px-5 py-3.5 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.03]"
            >
              <div>
                <div className="text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                  DepEd Order No. 015, s. 2026 Adjusted Transmutation Table (SY 2026–2027)
                </div>
                <div className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                  41 brackets converting Initial Grade (0.00–100.00) to Term Grade (60–100). Passing Initial Grade is 70.00 → 75.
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

      {/* TAB 4: Optional AI (BYOK) */}
      {activeTab === 'ai' && (
        <section className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-6 space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                Optional AI Helpers (Bring Your Own Key)
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
                All core grading, OMR scanning, curriculum, and student insights work 100% offline. Enable BYOK AI only if you want handwritten paper Vision AI scanning or AI-assisted SF9 narrative remarks.
              </p>
            </div>
            <span
              className={`inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                isAiReady(appSettings?.ai)
                  ? 'border-emerald-200 bg-emerald-50 text-[#15803D] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-[#34D399]'
                  : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-[#A1A1AA]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {isAiReady(appSettings?.ai) && appSettings?.ai
                  ? `Active · ${AI_PROVIDER_PRESETS[appSettings.ai.provider].shortLabel} (${appSettings.ai.model})`
                  : 'Off · 100% Offline Mode'}
              </span>
            </span>
          </div>

          {aiError && (
            <div
              ref={aiErrorRef}
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-[#FEF2F2] p-4 text-sm font-medium text-[#CE1126] dark:border-red-500/30 dark:bg-red-500/10 dark:text-[#F87171]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{aiError}</span>
            </div>
          )}

          {aiNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{aiNotice}</span>
            </div>
          )}

          {/* RA 10173 Privacy & Opt-In Consent */}
          <div className="rounded-xl border border-blue-200/80 bg-[#EFF6FF]/75 p-4 dark:border-[#38BDF8]/25 dark:bg-[#38BDF8]/[0.06] space-y-3">
            <div className="flex items-start gap-3">
              <Shield className="mt-0.5 h-5 w-5 shrink-0 text-[#0038A8] dark:text-[#38BDF8]" aria-hidden="true" />
              <div className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-zinc-300">
                <p className="text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                  RA 10173 AI Opt-In Privacy &amp; Verification Notice
                </p>
                <ul className="list-disc space-y-1 pl-4">
                  <li>
                    Requests go directly from your browser to your selected AI provider using your own key — GuroHelper never relays or logs your key or responses.
                  </li>
                  <li>
                    <strong>Automatic Name &amp; LRN Stripping:</strong> SF9 remark requests automatically remove learner names, middle initials, LRNs, emails, and phone numbers, using a neutral <code>[LEARNER]</code> token restored only on your device.
                  </li>
                  <li>
                    <strong>Privacy Header Mask:</strong> Vision AI covers the top header band of uploaded paper photos before sending, and grades answers strictly locally against your Master Answer Key.
                  </li>
                  <li>
                    <strong>Backup Key Hygiene:</strong> Your API key is stored locally in IndexedDB and is automatically stripped from exported <code>.json</code> backups.
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => setOpenLegalDoc('privacy')}
                  className="mt-1 inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-blue-200/80 bg-white px-2.5 py-1 text-xs font-semibold text-[#0038A8] hover:bg-blue-50 dark:border-[#38BDF8]/30 dark:bg-[#18181B] dark:text-[#38BDF8] dark:hover:bg-white/[0.06]"
                >
                  <span>Read Full Privacy Policy (RA 10173)</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-blue-200/80 bg-white/90 px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:border-white/[0.08] dark:bg-[#111114]/90 dark:text-[#F4F4F5]">
              <input
                type="checkbox"
                checked={Boolean(aiDraft.consentAcceptedAt)}
                onChange={(e) => handleToggleAiConsent(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0038A8] focus:ring-[#0038A8]"
              />
              <span>
                I understand and consent to sending anonymized metrics / header-masked images to my chosen BYOK AI provider, and I will verify all AI outputs before recording official grades.
              </span>
            </label>
          </div>

          <div ref={tutorialRef} className="scroll-mt-24">
            <GeminiApiKeyTutorial
              isOpen={isTutorialOpen}
              onToggle={() => setTutorialOpenOverride(!isTutorialOpen)}
              onFocusApiKeyInput={() => {
                apiKeyInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                apiKeyInputRef.current?.focus();
              }}
            />
          </div>

          <form onSubmit={(e) => void handleSaveAiSettings(e)} className="space-y-5">
            {/* Master Enable Switch */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200/70 bg-slate-50/80 p-4 dark:border-white/[0.07] dark:bg-[#111114]/90 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                  Enable Optional BYOK AI Features
                </div>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                  Requires accepting the RA 10173 notice above. Turn off anytime to stay strictly offline.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={aiDraft.enabled}
                disabled={!aiDraft.consentAcceptedAt}
                onClick={() => {
                  setAiError(null);
                  setAiDraft((prev) => ({ ...prev, enabled: !prev.enabled }));
                }}
                className={`inline-flex min-h-[44px] min-w-[132px] items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  aiDraft.enabled
                    ? 'bg-[#0038A8] text-white dark:bg-[#009BDE]'
                    : 'border border-slate-300/75 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]'
                }`}
              >
                {aiDraft.enabled ? 'AI Enabled' : 'AI Disabled'}
              </button>
            </div>

            {/* Provider Cards */}
            <div className="space-y-2">
              <div className="text-sm font-semibold text-slate-800 dark:text-zinc-200">
                1. Choose AI Provider
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {(['gemini', 'openai', 'openai_compatible'] as AiProvider[]).map((provId) => {
                  const preset = AI_PROVIDER_PRESETS[provId];
                  const selected = aiDraft.provider === provId;
                  return (
                    <button
                      key={provId}
                      type="button"
                      onClick={() => handleSelectAiProvider(provId)}
                      aria-pressed={selected}
                      className={`flex min-w-0 flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition ${
                        selected
                          ? 'border-[#0038A8] bg-[#EFF6FF]/60 ring-2 ring-[#0038A8]/20 dark:border-[#38BDF8] dark:bg-[#38BDF8]/10 dark:ring-[#38BDF8]/25'
                          : 'border-slate-200/75 bg-white hover:bg-slate-50 dark:border-white/[0.07] dark:bg-[#111114]/80 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                        {preset.label}
                      </span>
                      <span className="text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                        {preset.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Provider Credentials & Model */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="ai-api-key"
                    className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-zinc-300"
                  >
                    <KeyRound className="h-4 w-4 text-slate-500 dark:text-zinc-400" aria-hidden="true" />
                    <span>
                      API Key
                      {aiDraft.provider === 'openai_compatible' && isLocalhostUrl(aiDraft.customBaseUrl)
                        ? ' (Optional for Localhost)'
                        : ''}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setTutorialOpenOverride(true);
                      requestAnimationFrame(() => {
                        tutorialRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      });
                    }}
                    className="text-xs font-semibold text-[#0038A8] hover:underline dark:text-[#38BDF8]"
                  >
                    How to get a key?
                  </button>
                </div>
                <div className="relative flex items-center">
                  <input
                    ref={apiKeyInputRef}
                    id="ai-api-key"
                    type={showApiKey ? 'text' : 'password'}
                    value={aiDraft.apiKey}
                    onChange={(e) => {
                      setAiError(null);
                      setAiDraft((prev) => ({ ...prev, apiKey: e.target.value }));
                    }}
                    autoComplete="off"
                    placeholder={
                      aiDraft.provider === 'gemini'
                        ? 'AIza...'
                        : aiDraft.provider === 'openai'
                          ? 'sk-...'
                          : 'Optional for local Ollama; sk-or-... for OpenRouter'
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white py-2 pl-3.5 pr-12 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((prev) => !prev)}
                    aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                    className="absolute right-2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-200"
                  >
                    {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="ai-model"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300"
                >
                  Model Name
                </label>
                <input
                  id="ai-model"
                  type="text"
                  value={aiDraft.model}
                  onChange={(e) => {
                    setAiError(null);
                    setAiDraft((prev) => ({ ...prev, model: e.target.value }));
                  }}
                  placeholder={AI_PROVIDER_PRESETS[aiDraft.provider].defaultModel}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {AI_PROVIDER_PRESETS[aiDraft.provider].suggestedModels.map((modelOpt) => (
                    <button
                      key={modelOpt}
                      type="button"
                      onClick={() => setAiDraft((prev) => ({ ...prev, model: modelOpt }))}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        aiDraft.model === modelOpt
                          ? 'border-[#0038A8] bg-[#EFF6FF] text-[#0038A8] dark:border-[#38BDF8]/50 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {modelOpt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {aiDraft.provider === 'openai_compatible' && (
              <div>
                <label
                  htmlFor="ai-base-url"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300"
                >
                  Custom Base URL (without trailing <code>/chat/completions</code>)
                </label>
                <input
                  id="ai-base-url"
                  type="url"
                  value={aiDraft.customBaseUrl}
                  onChange={(e) => {
                    setAiError(null);
                    setAiDraft((prev) => ({ ...prev, customBaseUrl: e.target.value }));
                  }}
                  placeholder="https://openrouter.ai/api/v1 or http://localhost:11434/v1"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300/75 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>
            )}

            {/* Feature Checkboxes */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex min-h-[56px] min-w-0 cursor-pointer items-start gap-3 rounded-xl border border-slate-200/70 bg-slate-50/75 p-3.5 dark:border-white/[0.07] dark:bg-[#111114]/90">
                <input
                  type="checkbox"
                  checked={aiDraft.visionScanEnabled}
                  onChange={(e) =>
                    setAiDraft((prev) => ({ ...prev, visionScanEnabled: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0038A8] focus:ring-[#0038A8]"
                />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                    Vision AI Paper Scanner
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                    Enables Smart Scan &gt; Vision AI for handwritten &amp; non-OMR regular papers with top header masking.
                  </p>
                </div>
              </label>

              <label className="flex min-h-[56px] min-w-0 cursor-pointer items-start gap-3 rounded-xl border border-slate-200/70 bg-slate-50/75 p-3.5 dark:border-white/[0.07] dark:bg-[#111114]/90">
                <input
                  type="checkbox"
                  checked={aiDraft.narrativeCommentsEnabled}
                  onChange={(e) =>
                    setAiDraft((prev) => ({
                      ...prev,
                      narrativeCommentsEnabled: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0038A8] focus:ring-[#0038A8]"
                />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F5]">
                    AI Narrative SF9 Remarks
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                    Enables personalized AI drafting in Student Insights &gt; Report Card Remarks using stripped metrics.
                  </p>
                </div>
              </label>
            </div>

            {aiTestStatus && (
              <div
                className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
                  aiTestStatus.ok
                    ? 'border-emerald-200/80 bg-emerald-50 text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]'
                    : 'border-red-200 bg-[#FEF2F2] text-[#CE1126] dark:border-red-500/30 dark:bg-red-500/10 dark:text-[#F87171]'
                }`}
              >
                {aiTestStatus.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{aiTestStatus.message}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={aiSaving}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0F2B5B] disabled:opacity-60 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  {aiSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save AI Settings</span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={aiTesting}
                  onClick={() => void handleTestAiConnection()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#0038A8] bg-white px-4 py-2.5 text-sm font-semibold text-[#0038A8] transition hover:bg-[#EFF6FF] disabled:opacity-60 dark:border-[#38BDF8]/40 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                >
                  {aiTesting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Testing...</span>
                    </>
                  ) : (
                    <>
                      <Wifi className="h-4 w-4" aria-hidden="true" />
                      <span>Test Connection</span>
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleDisableAndWipeAiKey()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#CE1126] transition hover:bg-[#FEF2F2] dark:border-red-500/30 dark:bg-red-500/10 dark:text-[#F87171] dark:hover:bg-red-500/20"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Disable &amp; Wipe Key</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 5: Legal, Privacy & Data */}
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
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
                  <Database className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                    Local Backup &amp; Restore (.json)
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
                    Save a complete offline copy of your school profile, classes, learners, scores, and custom formulas, or restore a backup onto another browser or device.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 xl:shrink-0">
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

          {/* Legal & Policy Documents (Opens Popup Modal) */}
          <section className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                Legal, Privacy &amp; Licensing Policies
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
                Select any policy below to open the full document in a popup reader.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {(
                [
                  {
                    id: 'eula' as const,
                    title: 'Terms of Use (EULA)',
                    subtitle: `Version ${LEGAL_VERSION} · Teacher verification terms`,
                    icon: FileText,
                    iconClass:
                      'bg-[#EFF6FF] text-[#0038A8] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]',
                  },
                  {
                    id: 'privacy' as const,
                    title: 'Privacy Policy (RA 10173)',
                    subtitle: 'Local-first storage, camera & BYOK AI safeguards',
                    icon: Shield,
                    iconClass:
                      'bg-emerald-50 text-[#15803D] dark:bg-emerald-500/15 dark:text-[#34D399]',
                  },
                  {
                    id: 'licenses' as const,
                    title: 'Open-Source Licenses',
                    subtitle: 'Commercial-friendly MIT / Apache-2.0 / ISC list',
                    icon: Scale,
                    iconClass:
                      'bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#F59E0B]',
                  },
                ] as const
              ).map((doc) => {
                const Icon = doc.icon;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setOpenLegalDoc(doc.id)}
                    className="flex min-h-[84px] min-w-0 flex-col justify-between gap-3 rounded-xl border border-slate-200/75 bg-slate-50/75 p-4 text-left transition hover:border-[#0038A8]/40 hover:bg-[#EFF6FF]/50 dark:border-white/[0.07] dark:bg-[#111114]/90 dark:hover:border-[#38BDF8]/40 dark:hover:bg-white/[0.05]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${doc.iconClass}`}
                      >
                        <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-xs font-semibold text-[#0038A8] dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#38BDF8]">
                        Open
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
                        {doc.title}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                        {doc.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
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

            <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200/60 bg-slate-50 p-3.5 text-center dark:border-white/[0.06] dark:bg-[#111114]/90 sm:grid-cols-4">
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
                  {pendingRestore.summary.competencies}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                  Competencies
                </div>
              </div>
              <div>
                <div className="text-lg font-bold tabular-nums text-[#0F2B5B] dark:text-[#F4F4F5]">
                  {pendingRestore.summary.lessonPlans}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                  Lesson Plans
                </div>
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

      {/* Popup Legal & Policy Document Reader */}
      {openLegalDoc && (
        <LegalDocumentModal
          initialDoc={openLegalDoc}
          onClose={() => setOpenLegalDoc(null)}
        />
      )}
    </div>
  );
}

export default SettingsPage;
