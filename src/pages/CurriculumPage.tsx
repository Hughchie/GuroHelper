import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ListChecks,
  Users,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { GuideToggleButton, PageGuide } from '../components/PageGuide';
import { BulkPasteMelcsModal } from '../components/curriculum/BulkPasteMelcsModal';
import { CurriculumContextStrip } from '../components/curriculum/CurriculumContextStrip';
import { LessonPlanEditorModal } from '../components/curriculum/LessonPlanEditorModal';
import { LessonPlansTab } from '../components/curriculum/LessonPlansTab';
import { LinkAssessmentsModal } from '../components/curriculum/LinkAssessmentsModal';
import { MelcEditorModal } from '../components/curriculum/MelcEditorModal';
import { MelcsTrackerTab } from '../components/curriculum/MelcsTrackerTab';
import {
  CARD_CLASS,
  type ActiveTab,
  type CurriculumFeedback,
} from '../components/curriculum/curriculumHelpers';
import { useCurriculumData } from '../components/curriculum/hooks/useCurriculumData';
import { useLessonPlanManager } from '../components/curriculum/hooks/useLessonPlanManager';
import { useMelcManager } from '../components/curriculum/hooks/useMelcManager';

export function CurriculumPage() {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<ActiveTab>('melcs');
  const [feedback, setFeedback] = useState<CurriculumFeedback | null>(null);
  const resetConfirmationsRef = useRef<() => void>(() => {});

  const handleContextReset = useCallback(() => {
    resetConfirmationsRef.current();
  }, []);

  const data = useCurriculumData({ onContextReset: handleContextReset });

  const melcManager = useMelcManager({
    activeClass: data.activeClass,
    activeClassId: data.activeClassId,
    activeQuarter: data.activeQuarter,
    quarterCompetencies: data.quarterCompetencies,
    setFeedback,
  });

  const lessonManager = useLessonPlanManager({
    activeClass: data.activeClass,
    activeClassId: data.activeClassId,
    activeQuarter: data.activeQuarter,
    schoolProfile: data.schoolProfile,
    quarterCompetencies: data.quarterCompetencies,
    quarterLessonPlans: data.quarterLessonPlans,
    competencyById: data.competencyById,
    setActiveTab,
    setFeedback,
  });

  resetConfirmationsRef.current = () => {
    melcManager.setConfirmDeleteMelcId(null);
    lessonManager.setConfirmDeleteLessonId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5]">
            Curriculum &amp; Lessons
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Track DepEd MELCs pacing, align assessments, and export offline DLL/DLP PDFs.
          </p>
        </div>
        <GuideToggleButton pageId="curriculum" />
      </header>

      <PageGuide
        pageId="curriculum"
        title="How Curriculum & Lessons work"
        steps={[
          'Load starter DepEd MELCs for your grade & subject or bulk-paste your term’s competency list.',
          'Tap Planned, Taught, or Assessed as you teach, and link Class Record assessments to track alignment.',
          'Draft Daily Lesson Logs (DLL) or Detailed Lesson Plans (DLP) linked to MELCs and export printable A4 PDFs.',
        ]}
      />

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-[#CE1126] dark:border-red-500/30 dark:bg-red-950/35 dark:text-[#F87171]'
              : 'border-emerald-200 bg-emerald-50 text-[#15803D] dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-[#10B981]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {data.isLoading ? (
        <div
          className={`${CARD_CLASS} p-8 text-center text-sm text-slate-500 dark:text-[#A1A1AA]`}
        >
          Loading curriculum workspace...
        </div>
      ) : data.sortedClasses.length === 0 ? (
        <EmptyState
          icon={<Users className="h-7 w-7" aria-hidden="true" />}
          title="No Classes Added Yet"
          description="Create your first class section in My Classes so you can load grade-specific MELCs and draft DLL/DLP lesson plans."
          actionLabel="Go to My Classes"
          onAction={() => navigate('/classes')}
        />
      ) : (
        <>
          <CurriculumContextStrip
            sortedClasses={data.sortedClasses}
            activeClass={data.activeClass}
            activeQuarter={data.activeQuarter}
            kpiStats={data.kpiStats}
            quarterAssessmentsCount={data.quarterAssessments?.length ?? 0}
            onSelectClass={(id) => void data.handleSelectClass(id)}
            onSelectQuarter={(q) => void data.handleSelectQuarter(q)}
          />

          {/* Main Tabs */}
          <div
            role="tablist"
            aria-label="Curriculum sections"
            className="flex flex-wrap gap-2 border-b border-slate-200/80 pb-3 dark:border-white/[0.08]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'melcs'}
              onClick={() => setActiveTab('melcs')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                activeTab === 'melcs'
                  ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE] dark:text-white'
                  : 'border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#18181B]/95 dark:text-zinc-200 dark:hover:bg-white/[0.06]'
              }`}
            >
              <ListChecks className="h-4 w-4" aria-hidden="true" />
              MELCs Tracker
              <span
                className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                  activeTab === 'melcs'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-white/[0.08] dark:text-[#A1A1AA]'
                }`}
              >
                {data.kpiStats.totalMelcs}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'lessons'}
              onClick={() => setActiveTab('lessons')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                activeTab === 'lessons'
                  ? 'bg-[#0038A8] text-white shadow-xs dark:bg-[#009BDE] dark:text-white'
                  : 'border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.09] dark:bg-[#18181B]/95 dark:text-zinc-200 dark:hover:bg-white/[0.06]'
              }`}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              DLL / DLP Lesson Plans
              <span
                className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                  activeTab === 'lessons'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-white/[0.08] dark:text-[#A1A1AA]'
                }`}
              >
                {data.kpiStats.totalLessons}
              </span>
            </button>
          </div>

          {activeTab === 'melcs' && (
            <MelcsTrackerTab
              activeClass={data.activeClass}
              activeQuarter={data.activeQuarter}
              totalMelcsCount={data.kpiStats.totalMelcs}
              melcSearch={melcManager.melcSearch}
              melcStatusFilter={melcManager.melcStatusFilter}
              filteredCompetencies={melcManager.filteredCompetencies}
              assessmentById={data.assessmentById}
              categoryById={data.categoryById}
              confirmDeleteMelcId={melcManager.confirmDeleteMelcId}
              onSearchChange={melcManager.setMelcSearch}
              onStatusFilterChange={melcManager.setMelcStatusFilter}
              onLoadStarterMelcs={() => void melcManager.handleLoadStarterMelcs()}
              onOpenBulkModal={melcManager.handleOpenBulkModal}
              onOpenAddMelc={melcManager.handleOpenAddMelc}
              onOpenEditMelc={melcManager.handleOpenEditMelc}
              onSetCompetencyStatus={(comp, status) =>
                void melcManager.handleSetCompetencyStatus(comp, status)
              }
              onOpenLinkAssessment={melcManager.handleOpenLinkAssessment}
              onDraftLessonFromMelc={lessonManager.handleDraftLessonFromMelc}
              onRequestDeleteMelc={melcManager.setConfirmDeleteMelcId}
              onConfirmDeleteMelc={(comp) => void melcManager.handleDeleteMelc(comp)}
            />
          )}

          {activeTab === 'lessons' && (
            <LessonPlansTab
              activeQuarter={data.activeQuarter}
              totalLessonsCount={data.kpiStats.totalLessons}
              lessonTypeFilter={lessonManager.lessonTypeFilter}
              lessonStatusFilter={lessonManager.lessonStatusFilter}
              filteredLessonPlans={lessonManager.filteredLessonPlans}
              competencyById={data.competencyById}
              confirmDeleteLessonId={lessonManager.confirmDeleteLessonId}
              onTypeFilterChange={lessonManager.setLessonTypeFilter}
              onStatusFilterChange={lessonManager.setLessonStatusFilter}
              onOpenNewLesson={lessonManager.handleOpenNewLesson}
              onOpenEditLesson={lessonManager.handleOpenEditLesson}
              onExportLessonPdf={lessonManager.handleExportLessonPdf}
              onDuplicateLesson={(plan) => void lessonManager.handleDuplicateLesson(plan)}
              onRequestDeleteLesson={lessonManager.setConfirmDeleteLessonId}
              onConfirmDeleteLesson={(plan) => void lessonManager.handleDeleteLesson(plan)}
            />
          )}
        </>
      )}

      {melcManager.melcModal && (
        <MelcEditorModal
          melcModal={melcManager.melcModal}
          activeClass={data.activeClass}
          activeQuarter={data.activeQuarter}
          melcFormError={melcManager.melcFormError}
          savingMelc={melcManager.savingMelc}
          melcErrorRef={melcManager.melcErrorRef}
          melcModalScrollRef={melcManager.melcModalScrollRef}
          onChange={melcManager.setMelcModal}
          onSubmit={(e) => void melcManager.handleSaveMelc(e)}
          onClose={() => melcManager.setMelcModal(null)}
        />
      )}

      {melcManager.bulkModalOpen && (
        <BulkPasteMelcsModal
          activeQuarter={data.activeQuarter}
          bulkRawText={melcManager.bulkRawText}
          bulkSkipDuplicates={melcManager.bulkSkipDuplicates}
          importingBulk={melcManager.importingBulk}
          bulkPreviewItems={melcManager.bulkPreviewItems}
          bulkModalScrollRef={melcManager.bulkModalScrollRef}
          onRawTextChange={melcManager.setBulkRawText}
          onSkipDuplicatesChange={melcManager.setBulkSkipDuplicates}
          onImport={() => void melcManager.handleImportBulkMelcs()}
          onClose={() => melcManager.setBulkModalOpen(false)}
        />
      )}

      {melcManager.linkingCompetency && (
        <LinkAssessmentsModal
          linkingCompetency={melcManager.linkingCompetency}
          activeQuarter={data.activeQuarter}
          quarterAssessments={data.quarterAssessments}
          categoryById={data.categoryById}
          linkingAssessmentIds={melcManager.linkingAssessmentIds}
          savingLinks={melcManager.savingLinks}
          linkingModalScrollRef={melcManager.linkingModalScrollRef}
          onToggleAssessmentLink={melcManager.handleToggleAssessmentLink}
          onSaveLinks={() => void melcManager.handleSaveAssessmentLinks()}
          onOpenClassRecord={() => {
            melcManager.setLinkingCompetency(null);
            navigate('/class-record');
          }}
          onClose={() => melcManager.setLinkingCompetency(null)}
        />
      )}

      {lessonManager.lessonModal && (
        <LessonPlanEditorModal
          lessonModal={lessonManager.lessonModal}
          activeClass={data.activeClass}
          activeQuarter={data.activeQuarter}
          quarterCompetencies={data.quarterCompetencies}
          lessonFormError={lessonManager.lessonFormError}
          savingLesson={lessonManager.savingLesson}
          lessonErrorRef={lessonManager.lessonErrorRef}
          lessonModalScrollRef={lessonManager.lessonModalScrollRef}
          onChange={lessonManager.setLessonModal}
          onToggleCompetency={lessonManager.handleToggleLessonCompetency}
          onPopulateObjectivesFromMelcs={lessonManager.handlePopulateObjectivesFromMelcs}
          onSubmit={(e, exportPdf) => void lessonManager.handleSaveLesson(e, exportPdf)}
          onClose={() => lessonManager.setLessonModal(null)}
        />
      )}
    </div>
  );
}

export default CurriculumPage;
