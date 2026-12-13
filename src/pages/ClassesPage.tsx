import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileSpreadsheet,
  GraduationCap,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import {
  addStudent,
  createAssessment,
  createClass,
  softDeleteClass,
  softDeleteStudent,
  updateClass,
  updateSettings,
  updateStudent,
} from '../db/repositories';
import { getRecommendedPresetKey, getStarterAssessmentsForClass } from '../lib/grading';
import { PageGuide, GuideToggleButton } from '../components/PageGuide';
import { EmptyState } from '../components/EmptyState';
import { BulkStudentImportModal } from '../components/BulkStudentImportModal';
import {
  useAutoScrollIntoView,
  useResetModalScroll,
} from '../lib/hooks/useAutoScrollIntoView';
import type {
  ClassSection,
  Gender,
  GradingProfile,
  Quarter,
  SchoolProfile,
  Student,
} from '../types/models';

const GRADE_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const QUARTERS: Quarter[] = [1, 2, 3];

function sortStudentsDepEd(list: Student[]): Student[] {
  return [...list].sort((a, b) => {
    const lastCmp = a.lastName.localeCompare(b.lastName, undefined, { sensitivity: 'base' });
    if (lastCmp !== 0) return lastCmp;
    const firstCmp = a.firstName.localeCompare(b.firstName, undefined, { sensitivity: 'base' });
    if (firstCmp !== 0) return firstCmp;
    return a.middleInitial.localeCompare(b.middleInitial, undefined, { sensitivity: 'base' });
  });
}

function getDefaultSchoolYear(): string {
  const now = new Date();
  const year = now.getFullYear();
  const startYear = now.getMonth() >= 5 ? year : year - 1;
  return `${startYear}-${startYear + 1}`;
}

function normalizeLrnInput(value: string): string {
  return value.replace(/[\s-]/g, '').trim();
}

function isValidOptionalLrn(lrn: string): boolean {
  return lrn === '' || /^\d{12}$/.test(lrn);
}

interface ClassFormState {
  gradeLevel: number;
  section: string;
  subject: string;
  schoolYear: string;
  gradingProfileId: string;
  currentQuarter: Quarter;
}

interface StudentFormState {
  lastName: string;
  firstName: string;
  middleInitial: string;
  gender: Gender;
  lrn: string;
  notes: string;
}

export function ClassesPage() {
  const navigate = useNavigate();

  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const schoolProfiles = useLiveQuery<SchoolProfile[]>(
    () => db.schoolProfiles.filter((p) => p.deletedAt === null).toArray(),
    [],
  );
  const classes = useLiveQuery<ClassSection[]>(
    () => db.classes.filter((c) => c.deletedAt === null).toArray(),
    [],
  );
  const gradingProfiles = useLiveQuery<GradingProfile[]>(
    () => db.gradingProfiles.filter((g) => g.deletedAt === null).toArray(),
    [],
  );
  const students = useLiveQuery<Student[]>(
    () => db.students.filter((s) => s.deletedAt === null).toArray(),
    [],
  );

  const activeClasses = classes ?? [];
  const activeProfiles = gradingProfiles ?? [];
  const activeStudents = students ?? [];
  const schoolProfile = schoolProfiles?.[0] ?? null;

  const sortedClasses = useMemo(
    () =>
      [...activeClasses].sort(
        (a, b) => a.gradeLevel - b.gradeLevel || a.section.localeCompare(b.section),
      ),
    [activeClasses],
  );

  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Class create/edit modal state
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassSection | null>(null);
  const [classForm, setClassForm] = useState<ClassFormState>({
    gradeLevel: 7,
    section: '',
    subject: '',
    schoolYear: getDefaultSchoolYear(),
    gradingProfileId: '',
    currentQuarter: 1,
  });
  const [classFormError, setClassFormError] = useState<string | null>(null);
  const [savingClass, setSavingClass] = useState(false);

  // Archive class confirmation
  const [archivingClass, setArchivingClass] = useState<ClassSection | null>(null);

  // Add Single Student collapsible form
  const [showAddStudentForm, setShowAddStudentForm] = useState(false);
  const [newStudentForm, setNewStudentForm] = useState<StudentFormState>({
    lastName: '',
    firstName: '',
    middleInitial: '',
    gender: 'M',
    lrn: '',
    notes: '',
  });
  const [newStudentError, setNewStudentError] = useState<string | null>(null);
  const [savingNewStudent, setSavingNewStudent] = useState(false);

  // Edit Student modal
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const addStudentFormRef = useAutoScrollIntoView<HTMLFormElement>(showAddStudentForm);
  const classModalScrollRef = useResetModalScroll<HTMLDivElement>(
    classModalOpen,
    editingClass?.id ?? 'new',
  );
  const editStudentModalScrollRef = useResetModalScroll<HTMLDivElement>(
    Boolean(editingStudent),
    editingStudent?.id ?? null,
  );
  const [editStudentForm, setEditStudentForm] = useState<StudentFormState>({
    lastName: '',
    firstName: '',
    middleInitial: '',
    gender: 'M',
    lrn: '',
    notes: '',
  });
  const [editStudentError, setEditStudentError] = useState<string | null>(null);
  const [savingEditStudent, setSavingEditStudent] = useState(false);

  // Delete Student confirmation
  const [removingStudent, setRemovingStudent] = useState<Student | null>(null);

  // Bulk import modal
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  // Keep selectedClassId valid and synced with activeClassId initially
  useEffect(() => {
    if (sortedClasses.length === 0) {
      setSelectedClassId(null);
      return;
    }

    const stillExists =
      selectedClassId !== null && sortedClasses.some((c) => c.id === selectedClassId);
    if (stillExists) return;

    const fromSettings =
      settings?.activeClassId &&
      sortedClasses.some((c) => c.id === settings.activeClassId)
        ? settings.activeClassId
        : null;

    setSelectedClassId(fromSettings ?? sortedClasses[0].id);
  }, [sortedClasses, selectedClassId, settings?.activeClassId]);

  const selectedClass = useMemo(
    () => sortedClasses.find((c) => c.id === selectedClassId) ?? null,
    [sortedClasses, selectedClassId],
  );

  const studentCountsByClass = useMemo(() => {
    const counts = new Map<string, { male: number; female: number; total: number }>();
    for (const s of activeStudents) {
      const curr = counts.get(s.classId) ?? { male: 0, female: 0, total: 0 };
      if (s.gender === 'M') curr.male++;
      else curr.female++;
      curr.total++;
      counts.set(s.classId, curr);
    }
    return counts;
  }, [activeStudents]);

  const profileMap = useMemo(() => {
    const map = new Map<string, GradingProfile>();
    for (const p of activeProfiles) {
      map.set(p.id, p);
    }
    return map;
  }, [activeProfiles]);

  const selectedClassStudents = useMemo(() => {
    if (!selectedClass) return [];
    const query = searchQuery.trim().toLowerCase();
    const list = activeStudents.filter((s) => s.classId === selectedClass.id);
    if (!query) return list;
    return list.filter(
      (s) =>
        s.lastName.toLowerCase().includes(query) ||
        s.firstName.toLowerCase().includes(query) ||
        s.lrn.includes(query),
    );
  }, [activeStudents, selectedClass, searchQuery]);

  const maleStudents = useMemo(
    () => sortStudentsDepEd(selectedClassStudents.filter((s) => s.gender === 'M')),
    [selectedClassStudents],
  );

  const femaleStudents = useMemo(
    () => sortStudentsDepEd(selectedClassStudents.filter((s) => s.gender === 'F')),
    [selectedClassStudents],
  );

  const totalRosterCount = useMemo(() => {
    if (!selectedClass) return 0;
    return studentCountsByClass.get(selectedClass.id)?.total ?? 0;
  }, [selectedClass, studentCountsByClass]);

  // Class Modal handlers
  const openCreateClassModal = () => {
    setEditingClass(null);
    setClassFormError(null);
    const defaultGrade = settings?.gradeLevelConfig?.selectedGrades?.[0] ?? 7;
    setClassForm({
      gradeLevel: defaultGrade,
      section: '',
      subject: '',
      schoolYear: schoolProfile?.schoolYear?.trim() || getDefaultSchoolYear(),
      gradingProfileId: activeProfiles[0]?.id ?? '',
      currentQuarter: settings?.activeQuarter ?? 1,
    });
    setClassModalOpen(true);
  };

  const openEditClassModal = (cls: ClassSection) => {
    setEditingClass(cls);
    setClassFormError(null);
    setClassForm({
      gradeLevel: cls.gradeLevel,
      section: cls.section,
      subject: cls.subject,
      schoolYear: cls.schoolYear,
      gradingProfileId: cls.gradingProfileId || activeProfiles[0]?.id || '',
      currentQuarter: cls.currentQuarter,
    });
    setClassModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const section = classForm.section.trim();
    const subject = classForm.subject.trim();
    const schoolYear = classForm.schoolYear.trim();

    if (!section) {
      setClassFormError('Please enter a section name (e.g. Narra).');
      return;
    }
    if (!subject) {
      setClassFormError('Please enter a subject (e.g. Mathematics).');
      return;
    }
    if (!schoolYear) {
      setClassFormError('Please enter the school year (e.g. 2025-2026).');
      return;
    }
    if (!classForm.gradingProfileId) {
      setClassFormError('Please select a grading formula profile.');
      return;
    }

    setSavingClass(true);
    setClassFormError(null);

    try {
      const formattedName = `Grade ${classForm.gradeLevel} - ${section}`;

      if (editingClass) {
        await updateClass(editingClass.id, {
          name: formattedName,
          gradeLevel: classForm.gradeLevel,
          section,
          subject,
          schoolYear,
          gradingProfileId: classForm.gradingProfileId,
          currentQuarter: classForm.currentQuarter,
        });
        setStatusBanner(`Updated ${formattedName} (${subject}).`);
      } else {
        const created = await createClass({
          name: formattedName,
          gradeLevel: classForm.gradeLevel,
          section,
          subject,
          schoolYear,
          gradingProfileId: classForm.gradingProfileId,
          currentQuarter: classForm.currentQuarter,
        });

        // Auto-seed age-appropriate starter assessments for Terms 1-3 based on grade level & 2026 preset
        const selectedProfile = activeProfiles.find((p) => p.id === classForm.gradingProfileId);
        if (selectedProfile) {
          const starterTemplates = getStarterAssessmentsForClass(created.gradeLevel, selectedProfile);
          const today = new Date().toISOString().slice(0, 10);
          for (const term of [1, 2, 3] as Quarter[]) {
            for (const tpl of starterTemplates) {
              await createAssessment({
                classId: created.id,
                quarter: term,
                categoryId: tpl.categoryId,
                title: tpl.title,
                date: today,
                totalPoints: tpl.totalPoints,
                subWeight: tpl.subWeight,
                orderIndex: tpl.orderIndex,
              });
            }
          }
        }

        setSelectedClassId(created.id);
        if (!settings?.activeClassId) {
          await updateSettings({
            activeClassId: created.id,
            activeQuarter: created.currentQuarter,
          });
        }
        setStatusBanner(
          `Created ${formattedName} (${subject}) with starter Term 1–3 assessments. Now add your students below!`,
        );
      }
      setClassModalOpen(false);
    } catch (err) {
      setClassFormError(err instanceof Error ? err.message : 'Failed to save class.');
    } finally {
      setSavingClass(false);
    }
  };

  const handleConfirmArchiveClass = async () => {
    if (!archivingClass) return;
    const archivedName = `Grade ${archivingClass.gradeLevel} – ${archivingClass.section}`;
    const archivedId = archivingClass.id;
    await softDeleteClass(archivedId);
    setArchivingClass(null);
    if (selectedClassId === archivedId) {
      setSelectedClassId(null);
    }
    setStatusBanner(`Archived ${archivedName}.`);
  };

  // Single Student handlers
  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass) return;

    const lastName = newStudentForm.lastName.trim();
    const firstName = newStudentForm.firstName.trim();
    const middleInitial = newStudentForm.middleInitial.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2);
    const lrn = normalizeLrnInput(newStudentForm.lrn);

    if (!lastName || !firstName) {
      setNewStudentError('Last Name and First Name are required.');
      return;
    }
    if (!isValidOptionalLrn(lrn)) {
      setNewStudentError('LRN must be exactly 12 digits (or leave blank).');
      return;
    }

    setSavingNewStudent(true);
    setNewStudentError(null);

    try {
      await addStudent({
        classId: selectedClass.id,
        lastName,
        firstName,
        middleInitial,
        gender: newStudentForm.gender,
        lrn,
        notes: newStudentForm.notes.trim(),
      });
      setNewStudentForm((prev) => ({
        lastName: '',
        firstName: '',
        middleInitial: '',
        gender: prev.gender,
        lrn: '',
        notes: '',
      }));
      setStatusBanner(`Added ${lastName}, ${firstName} to roster.`);
    } catch (err) {
      setNewStudentError(err instanceof Error ? err.message : 'Failed to add student.');
    } finally {
      setSavingNewStudent(false);
    }
  };

  const openEditStudentModal = (student: Student) => {
    setEditingStudent(student);
    setEditStudentError(null);
    setEditStudentForm({
      lastName: student.lastName,
      firstName: student.firstName,
      middleInitial: student.middleInitial,
      gender: student.gender,
      lrn: student.lrn,
      notes: student.notes,
    });
  };

  const handleSaveEditStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;

    const lastName = editStudentForm.lastName.trim();
    const firstName = editStudentForm.firstName.trim();
    const middleInitial = editStudentForm.middleInitial.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2);
    const lrn = normalizeLrnInput(editStudentForm.lrn);

    if (!lastName || !firstName) {
      setEditStudentError('Last Name and First Name are required.');
      return;
    }
    if (!isValidOptionalLrn(lrn)) {
      setEditStudentError('LRN must be exactly 12 digits (or leave blank).');
      return;
    }

    setSavingEditStudent(true);
    setEditStudentError(null);

    try {
      await updateStudent(editingStudent.id, {
        lastName,
        firstName,
        middleInitial,
        gender: editStudentForm.gender,
        lrn,
        notes: editStudentForm.notes.trim(),
      });
      setEditingStudent(null);
      setStatusBanner(`Updated ${lastName}, ${firstName}.`);
    } catch (err) {
      setEditStudentError(err instanceof Error ? err.message : 'Failed to update student.');
    } finally {
      setSavingEditStudent(false);
    }
  };

  const handleConfirmRemoveStudent = async () => {
    if (!removingStudent) return;
    const name = `${removingStudent.lastName}, ${removingStudent.firstName}`;
    await softDeleteStudent(removingStudent.id);
    setRemovingStudent(null);
    setStatusBanner(`Removed ${name} from active roster.`);
  };

  const handleOpenClassRecord = async (cls: ClassSection) => {
    await updateSettings({
      activeClassId: cls.id,
      activeQuarter: cls.currentQuarter,
    });
    navigate('/class-record');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5] sm:text-3xl">
            My Classes &amp; Student Rosters
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Organize your Grade 1–10 sections and Male / Female alphabetical rosters.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <GuideToggleButton pageId="classes" />
          <button
            type="button"
            onClick={openCreateClassModal}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Class
          </button>
        </div>
      </header>

      <PageGuide
        pageId="classes"
        title="How Classes & Rosters Work"
        steps={[
          'Click + New Class to set your Grade Level (1–10), Section, Subject, and DepEd Grading Formula.',
          'Add learners one by one or click Bulk Paste / CSV to paste Male and Female name lists at once.',
          'Learners are automatically split into Male & Female lists sorted alphabetically by Last Name.',
        ]}
      />

      {statusBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {sortedClasses.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="h-7 w-7" aria-hidden="true" />}
          title="Create your first class section"
          description="Set up a Grade 1–10 class with its DepEd grading formula, then add or paste your Male and Female student roster."
          actionLabel="+ Create Your First Class"
          onAction={openCreateClassModal}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left/Top Class List */}
          <aside className="lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/65 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600 dark:text-zinc-300">
                  Class Sections ({sortedClasses.length})
                </h2>
                <button
                  type="button"
                  onClick={openCreateClassModal}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#0038A8] hover:bg-blue-100 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/25"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add
                </button>
              </div>

              <div className="space-y-2">
                {sortedClasses.map((cls) => {
                  const isSelected = selectedClass?.id === cls.id;
                  const counts = studentCountsByClass.get(cls.id) ?? {
                    male: 0,
                    female: 0,
                    total: 0,
                  };
                  const profile = profileMap.get(cls.gradingProfileId);

                  return (
                    <div
                      key={cls.id}
                      className={`rounded-xl border p-3 transition-colors ${
                        isSelected
                          ? 'border-[#0038A8] bg-[#EFF6FF]/60 ring-1 ring-[#0038A8]/20 dark:border-[#38BDF8]/50 dark:bg-[#38BDF8]/[0.08] dark:ring-[#38BDF8]/20'
                          : 'border-slate-200/60 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-white/[0.06] dark:bg-white/[0.03] dark:hover:border-white/[0.12] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedClassId(cls.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                              Grade {cls.gradeLevel} – {cls.section}
                            </span>
                            <span className="shrink-0 rounded-full border border-[#F59E0B]/40 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-[#D97706] tabular-nums dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-[#F59E0B]">
                              Q{cls.currentQuarter}
                            </span>
                          </div>
                          <p className="truncate text-xs font-medium text-slate-700 dark:text-zinc-300">
                            {cls.subject}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-[#A1A1AA]">
                            {counts.male} M · {counts.female} F ({counts.total}) · SY {cls.schoolYear}
                          </p>
                          {profile && (
                            <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-zinc-500">
                              {profile.name}
                            </p>
                          )}
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditClassModal(cls)}
                            title="Edit class"
                            aria-label={`Edit Grade ${cls.gradeLevel} – ${cls.section}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-[#0038A8] dark:text-[#A1A1AA] dark:hover:bg-white/[0.08] dark:hover:text-[#38BDF8]"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setArchivingClass(cls)}
                            title="Archive class"
                            aria-label={`Archive Grade ${cls.gradeLevel} – ${cls.section}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-[#FEF2F2] hover:text-[#CE1126] dark:text-[#A1A1AA] dark:hover:bg-red-500/15 dark:hover:text-[#F87171]"
                          >
                            <Archive className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right/Main Student Roster */}
          <section className="space-y-4 lg:col-span-8">
            {selectedClass && (
              <>
                {/* Selected Class Banner */}
                <div className="rounded-2xl border border-slate-200/65 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                          Grade {selectedClass.gradeLevel} – {selectedClass.section}
                        </h2>
                        <span className="rounded-full border border-[#F59E0B]/40 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-[#D97706] tabular-nums dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-[#F59E0B]">
                          Term {selectedClass.currentQuarter}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-slate-600 dark:text-[#A1A1AA]">
                        {selectedClass.subject} · SY {selectedClass.schoolYear} ·{' '}
                        {profileMap.get(selectedClass.gradingProfileId)?.name ?? 'Grading Profile'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenClassRecord(selectedClass)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200/75 bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F2B5B] transition-colors hover:border-blue-200 hover:bg-[#EFF6FF] hover:text-[#0038A8] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:border-[#38BDF8]/40 dark:hover:bg-[#38BDF8]/10 dark:hover:text-[#38BDF8]"
                      >
                        <ClipboardList className="h-4 w-4" aria-hidden="true" />
                        Open Class Record
                      </button>

                      <button
                        type="button"
                        onClick={() => setBulkModalOpen(true)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-blue-200/80 bg-[#EFF6FF] px-3.5 py-2 text-xs font-semibold text-[#0038A8] transition-colors hover:bg-blue-100 dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:hover:bg-[#38BDF8]/20"
                      >
                        <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                        Bulk Paste / CSV
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowAddStudentForm((prev) => !prev)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0038A8] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                      >
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        {showAddStudentForm ? 'Hide Add Form' : '+ Add Student'}
                      </button>
                    </div>
                  </div>

                  {/* Add Single Student Inline Form */}
                  {showAddStudentForm && (
                    <form
                      ref={addStudentFormRef}
                      onSubmit={handleAddStudent}
                      className="mt-5 scroll-mt-24 rounded-xl border border-blue-200/80 bg-[#F8FAFC] p-4 dark:border-white/[0.06] dark:bg-[#111114]/90"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                          Add Single Student
                        </h3>
                        <button
                          type="button"
                          onClick={() => setShowAddStudentForm(false)}
                          className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
                        >
                          Close
                        </button>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                          <label
                            htmlFor="add-last-name"
                            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                          >
                            Last Name *
                          </label>
                          <input
                            id="add-last-name"
                            type="text"
                            required
                            value={newStudentForm.lastName}
                            onChange={(e) =>
                              setNewStudentForm((prev) => ({ ...prev, lastName: e.target.value }))
                            }
                            placeholder="Dela Cruz"
                            className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label
                            htmlFor="add-first-name"
                            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                          >
                            First Name *
                          </label>
                          <input
                            id="add-first-name"
                            type="text"
                            required
                            value={newStudentForm.firstName}
                            onChange={(e) =>
                              setNewStudentForm((prev) => ({ ...prev, firstName: e.target.value }))
                            }
                            placeholder="Juan"
                            className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label
                            htmlFor="add-mi"
                            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                          >
                            M.I.
                          </label>
                          <input
                            id="add-mi"
                            type="text"
                            maxLength={2}
                            value={newStudentForm.middleInitial}
                            onChange={(e) =>
                              setNewStudentForm((prev) => ({
                                ...prev,
                                middleInitial: e.target.value,
                              }))
                            }
                            placeholder="A"
                            className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 uppercase placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                            Gender *
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {(['M', 'F'] as const).map((g) => (
                              <button
                                key={g}
                                type="button"
                                onClick={() =>
                                  setNewStudentForm((prev) => ({ ...prev, gender: g }))
                                }
                                className={`min-h-[44px] rounded-xl border text-sm font-bold transition-colors ${
                                  newStudentForm.gender === g
                                    ? 'border-[#0038A8] bg-[#0038A8] text-white dark:border-[#009BDE] dark:bg-[#009BDE]'
                                    : 'border-slate-200/75 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                                }`}
                              >
                                {g}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="sm:col-span-6">
                          <label
                            htmlFor="add-lrn"
                            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                          >
                            12-Digit LRN (Optional)
                          </label>
                          <input
                            id="add-lrn"
                            type="text"
                            inputMode="numeric"
                            maxLength={14}
                            value={newStudentForm.lrn}
                            onChange={(e) =>
                              setNewStudentForm((prev) => ({ ...prev, lrn: e.target.value }))
                            }
                            placeholder="e.g. 109283746501"
                            className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                          />
                        </div>

                        <div className="flex items-end sm:col-span-6">
                          <button
                            type="submit"
                            disabled={savingNewStudent}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0038A8] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                          >
                            <UserPlus className="h-4 w-4" aria-hidden="true" />
                            {savingNewStudent ? 'Adding...' : 'Add to Roster'}
                          </button>
                        </div>
                      </div>

                      {newStudentError && (
                        <p className="mt-2.5 text-xs font-semibold text-[#CE1126] dark:text-[#F87171]">
                          {newStudentError}
                        </p>
                      )}
                    </form>
                  )}
                </div>

                {/* Roster Search + Count Bar */}
                {totalRosterCount > 0 && (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1 sm:max-w-xs">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by name or LRN..."
                        className="min-h-[40px] w-full rounded-xl border border-slate-200/80 bg-white pr-3 pl-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-[#0038A8] ring-1 ring-blue-200 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] dark:ring-[#38BDF8]/25">
                        Male: {maleStudents.length}
                      </span>
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-[#F59E0B] dark:ring-amber-500/25">
                        Female: {femaleStudents.length}
                      </span>
                      <span className="rounded-full bg-white px-3 py-1 text-slate-700 ring-1 ring-slate-200/75 dark:bg-[#18181B]/95 dark:text-zinc-300 dark:ring-white/[0.08]">
                        Total: {maleStudents.length + femaleStudents.length}
                      </span>
                    </div>
                  </div>
                )}

                {/* Empty Roster State */}
                {totalRosterCount === 0 ? (
                  <EmptyState
                    icon={<Users className="h-7 w-7" aria-hidden="true" />}
                    title="No students in this class yet"
                    description="Add learners individually or paste your entire Male & Female roster from Excel or a list."
                    actionLabel="Bulk Paste / CSV Import"
                    onAction={() => setBulkModalOpen(true)}
                  />
                ) : (
                  <div className="space-y-5">
                    <GenderRosterCard
                      title="MALE"
                      accentClass="bg-blue-50 text-[#0038A8] border-slate-200/60 dark:bg-[#38BDF8]/[0.08] dark:text-[#38BDF8] dark:border-white/[0.06]"
                      students={maleStudents}
                      onEdit={openEditStudentModal}
                      onRemove={setRemovingStudent}
                    />
                    <GenderRosterCard
                      title="FEMALE"
                      accentClass="bg-amber-50 text-amber-900 border-slate-200/60 dark:bg-amber-500/[0.08] dark:text-[#F59E0B] dark:border-white/[0.06]"
                      students={femaleStudents}
                      onEdit={openEditStudentModal}
                      onRemove={setRemovingStudent}
                    />
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* Create / Edit Class Modal */}
      {classModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="class-modal-title"
        >
          <div
            ref={classModalScrollRef}
            className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-y-contain rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
          >
            <div className="flex items-center justify-between border-b border-slate-200/60 bg-[#F8FAFC] px-5 py-4 dark:border-white/[0.06] dark:bg-white/[0.03]">
              <h2 id="class-modal-title" className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                {editingClass ? 'Edit Class Section' : 'Create New Class Section'}
              </h2>
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                aria-label="Close class modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-[#A1A1AA] dark:hover:bg-white/[0.08]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveClass} className="space-y-4 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="class-grade-level"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    Grade Level (1–10) *
                  </label>
                  <select
                    id="class-grade-level"
                    value={classForm.gradeLevel}
                    onChange={(e) =>
                      setClassForm((prev) => ({
                        ...prev,
                        gradeLevel: Number(e.target.value),
                      }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                  >
                    {GRADE_LEVELS.map((grade) => (
                      <option key={grade} value={grade}>
                        Grade {grade}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="class-section"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    Section *
                  </label>
                  <input
                    id="class-section"
                    type="text"
                    required
                    value={classForm.section}
                    onChange={(e) =>
                      setClassForm((prev) => ({ ...prev, section: e.target.value }))
                    }
                    placeholder="e.g. Narra"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="class-subject"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    Subject *
                  </label>
                  <input
                    id="class-subject"
                    type="text"
                    required
                    value={classForm.subject}
                    onChange={(e) =>
                      setClassForm((prev) => {
                        const nextSubject = e.target.value;
                        if (!editingClass) {
                          const recKey = getRecommendedPresetKey(nextSubject, prev.gradeLevel);
                          const recProfile = activeProfiles.find((p) => p.presetKey === recKey);
                          if (recProfile) {
                            return { ...prev, subject: nextSubject, gradingProfileId: recProfile.id };
                          }
                        }
                        return { ...prev, subject: nextSubject };
                      })
                    }
                    placeholder="e.g. Mathematics"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="class-school-year"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    School Year *
                  </label>
                  <input
                    id="class-school-year"
                    type="text"
                    required
                    value={classForm.schoolYear}
                    onChange={(e) =>
                      setClassForm((prev) => ({ ...prev, schoolYear: e.target.value }))
                    }
                    placeholder="2025-2026"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="class-grading-profile"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                >
                  Grading Formula Profile *
                </label>
                <select
                  id="class-grading-profile"
                  value={classForm.gradingProfileId}
                  onChange={(e) =>
                    setClassForm((prev) => ({
                      ...prev,
                      gradingProfileId: e.target.value,
                    }))
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                >
                  {activeProfiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Active Term
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {QUARTERS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() =>
                        setClassForm((prev) => ({ ...prev, currentQuarter: q }))
                      }
                      className={`min-h-[44px] rounded-xl border text-sm font-bold transition-colors ${
                        classForm.currentQuarter === q
                          ? 'border-[#F59E0B] bg-amber-50 text-[#D97706] ring-1 ring-[#F59E0B]/40 dark:border-amber-500/50 dark:bg-amber-500/15 dark:text-[#F59E0B]'
                          : 'border-slate-200/75 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      T{q}
                    </button>
                  ))}
                </div>
              </div>

              {classFormError && (
                <p className="rounded-xl border border-red-200 bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#CE1126] dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171]">
                  {classFormError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setClassModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200/75 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingClass}
                  className="min-h-[44px] rounded-xl bg-[#0038A8] px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#0F2B5B] disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  {savingClass
                    ? 'Saving...'
                    : editingClass
                      ? 'Save Changes'
                      : 'Create Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Archive Class Confirmation Modal */}
      {archivingClass && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="archive-class-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200/65 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
            <h2 id="archive-class-title" className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
              Archive Grade {archivingClass.gradeLevel} – {archivingClass.section}?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
              This will remove <span className="font-semibold text-slate-800 dark:text-[#F4F4F5]">{archivingClass.subject}</span> from
              your active class list. Student and grade records remain safely archived in your
              local database.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setArchivingClass(null)}
                className="min-h-[44px] rounded-xl border border-slate-200/75 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmArchiveClass}
                className="min-h-[44px] rounded-xl bg-[#CE1126] px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Archive Class
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editingStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-student-title"
        >
          <div
            ref={editStudentModalScrollRef}
            className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-y-contain rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]"
          >
            <div className="flex items-center justify-between border-b border-slate-200/60 bg-[#F8FAFC] px-5 py-4 dark:border-white/[0.06] dark:bg-white/[0.03]">
              <h2 id="edit-student-title" className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
                Edit Learner Details
              </h2>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                aria-label="Close edit student modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-[#A1A1AA] dark:hover:bg-white/[0.08]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditStudent} className="space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="edit-last-name"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    Last Name *
                  </label>
                  <input
                    id="edit-last-name"
                    type="text"
                    required
                    value={editStudentForm.lastName}
                    onChange={(e) =>
                      setEditStudentForm((prev) => ({ ...prev, lastName: e.target.value }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label
                    htmlFor="edit-first-name"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    First Name *
                  </label>
                  <input
                    id="edit-first-name"
                    type="text"
                    required
                    value={editStudentForm.firstName}
                    onChange={(e) =>
                      setEditStudentForm((prev) => ({ ...prev, firstName: e.target.value }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="edit-mi"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    M.I.
                  </label>
                  <input
                    id="edit-mi"
                    type="text"
                    maxLength={2}
                    value={editStudentForm.middleInitial}
                    onChange={(e) =>
                      setEditStudentForm((prev) => ({ ...prev, middleInitial: e.target.value }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 uppercase focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Gender *
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['M', 'F'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() =>
                          setEditStudentForm((prev) => ({ ...prev, gender: g }))
                        }
                        className={`min-h-[44px] rounded-xl border text-sm font-bold transition-colors ${
                          editStudentForm.gender === g
                            ? 'border-[#0038A8] bg-[#0038A8] text-white dark:border-[#009BDE] dark:bg-[#009BDE]'
                            : 'border-slate-200/75 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        {g === 'M' ? 'Male (M)' : 'Female (F)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="edit-lrn"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    12-Digit LRN (Optional)
                  </label>
                  <input
                    id="edit-lrn"
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={editStudentForm.lrn}
                    onChange={(e) =>
                      setEditStudentForm((prev) => ({ ...prev, lrn: e.target.value }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-notes"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                >
                  Notes (Optional)
                </label>
                <input
                  id="edit-notes"
                  type="text"
                  value={editStudentForm.notes}
                  onChange={(e) =>
                    setEditStudentForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Optional learner remarks"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none focus:ring-2 focus:ring-[#0038A8]/20 dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:placeholder:text-zinc-500 dark:focus:border-[#38BDF8]/60 dark:focus:ring-[#38BDF8]/20"
                />
              </div>

              {editStudentError && (
                <p className="rounded-xl border border-red-200 bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#CE1126] dark:border-red-500/25 dark:bg-red-500/10 dark:text-[#F87171]">
                  {editStudentError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200/75 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEditStudent}
                  className="min-h-[44px] rounded-xl bg-[#0038A8] px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#0F2B5B] disabled:opacity-50 dark:bg-[#009BDE] dark:hover:bg-[#0284C7]"
                >
                  {savingEditStudent ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remove Student Confirmation Modal */}
      {removingStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-student-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200/65 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
            <h2 id="remove-student-title" className="text-lg font-bold text-[#0F2B5B] dark:text-[#F4F4F5]">
              Remove {removingStudent.lastName}, {removingStudent.firstName}?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
              This removes the learner from the active class roster and class record tables.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRemovingStudent(null)}
                className="min-h-[44px] rounded-xl border border-slate-200/75 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoveStudent}
                className="min-h-[44px] rounded-xl bg-[#CE1126] px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Remove Student
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Paste / CSV Import Modal */}
      {selectedClass && (
        <BulkStudentImportModal
          isOpen={bulkModalOpen}
          classId={selectedClass.id}
          className={`Grade ${selectedClass.gradeLevel} – ${selectedClass.section} (${selectedClass.subject})`}
          onClose={() => setBulkModalOpen(false)}
          onImported={(count) =>
            setStatusBanner(`Imported ${count} ${count === 1 ? 'student' : 'students'} into roster.`)
          }
        />
      )}
    </div>
  );
}

interface GenderRosterCardProps {
  title: 'MALE' | 'FEMALE';
  accentClass: string;
  students: Student[];
  onEdit: (student: Student) => void;
  onRemove: (student: Student) => void;
}

function GenderRosterCard({
  title,
  accentClass,
  students,
  onEdit,
  onRemove,
}: GenderRosterCardProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/65 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-6px_rgba(15,23,42,0.05)] dark:border-white/[0.07] dark:bg-[#18181B]/95 dark:shadow-[0_1px_2px_rgba(0,0,0,0.45),0_10px_28px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)]">
      <div className={`flex items-center justify-between border-b px-4 py-3 ${accentClass}`}>
        <h3 className="text-xs font-bold tracking-wider uppercase">{title}</h3>
        <span className="text-xs font-bold tabular-nums">
          {students.length} {students.length === 1 ? 'Learner' : 'Learners'}
        </span>
      </div>

      {students.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-[#A1A1AA]">
          No {title.toLowerCase()} learners matching current filter.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200/60 text-left text-sm dark:divide-white/[0.05]">
            <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-white/[0.03] dark:text-[#A1A1AA]">
              <tr>
                <th className="w-12 px-4 py-2.5">#</th>
                <th className="px-4 py-2.5">Learner Name (Last, First M.I.)</th>
                <th className="px-4 py-2.5">LRN</th>
                <th className="w-28 px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 bg-white dark:divide-white/[0.05] dark:bg-[#18181B]/95">
              {students.map((student, index) => (
                <tr key={student.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                  <td className="px-4 py-2.5 text-xs font-medium text-slate-500 tabular-nums dark:text-[#A1A1AA]">
                    {index + 1}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900 dark:text-[#F4F4F5]">
                      {student.lastName}, {student.firstName}
                      {student.middleInitial ? ` ${student.middleInitial}.` : ''}
                    </div>
                    {student.notes && (
                      <div className="text-xs text-slate-500 dark:text-[#A1A1AA]">{student.notes}</div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums dark:text-[#A1A1AA]">
                    {student.lrn || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(student)}
                        aria-label={`Edit ${student.lastName}, ${student.firstName}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-[#EFF6FF] hover:text-[#0038A8] dark:text-[#A1A1AA] dark:hover:bg-[#38BDF8]/10 dark:hover:text-[#38BDF8]"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemove(student)}
                        aria-label={`Remove ${student.lastName}, ${student.firstName}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-[#FEF2F2] hover:text-[#CE1126] dark:text-[#A1A1AA] dark:hover:bg-red-500/15 dark:hover:text-[#F87171]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default ClassesPage;
