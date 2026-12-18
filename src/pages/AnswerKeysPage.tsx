import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, FileCheck2, X } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { GuideToggleButton, PageGuide } from '../components/PageGuide';
import { AnswerKeyEditorView } from '../components/answer-keys/AnswerKeyEditorView';
import { AnswerKeysContextBar } from '../components/answer-keys/AnswerKeysContextBar';
import { AnswerKeysListView } from '../components/answer-keys/AnswerKeysListView';
import { QuickAssessmentModal } from '../components/answer-keys/QuickAssessmentModal';
import {
  scrollToElement,
  type AnswerKeysFeedback,
} from '../components/answer-keys/answerKeysHelpers';
import { useAnswerKeyActions } from '../components/answer-keys/hooks/useAnswerKeyActions';
import { useAnswerKeyEditor } from '../components/answer-keys/hooks/useAnswerKeyEditor';
import { useAnswerKeysData } from '../components/answer-keys/hooks/useAnswerKeysData';

export function AnswerKeysPage() {
  const navigate = useNavigate();

  const [feedback, setFeedback] = useState<AnswerKeysFeedback | null>(null);
  const [feedbackErrorNonce, setFeedbackErrorNonce] = useState(0);
  const feedbackErrorRef = useRef<HTMLDivElement | null>(null);
  const resetContextStateRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (feedback?.type === 'error') {
      scrollToElement(feedbackErrorRef.current);
    }
  }, [feedback, feedbackErrorNonce]);

  const reportErrorFeedback = useCallback((msg: string) => {
    setFeedback({ type: 'error', message: msg });
    setFeedbackErrorNonce((n) => n + 1);
  }, []);

  const handleContextReset = useCallback(() => {
    resetContextStateRef.current();
  }, []);

  const data = useAnswerKeysData({ onContextReset: handleContextReset });

  const actions = useAnswerKeyActions({
    activeClass: data.activeClass,
    activeQuarter: data.activeQuarter,
    schoolProfile: data.schoolProfile,
    assessmentById: data.assessmentById,
    setFeedback,
    reportErrorFeedback,
  });

  const editorHook = useAnswerKeyEditor({
    activeClass: data.activeClass,
    activeClassId: data.activeClassId,
    activeQuarter: data.activeQuarter,
    isGmrc: data.isGmrc,
    assessmentById: data.assessmentById,
    assessmentsByDomainGroup: data.assessmentsByDomainGroup,
    setFeedback,
    onDownloadPdf: actions.handleDownloadPdf,
  });

  resetContextStateRef.current = () => {
    editorHook.setEditor(null);
    actions.setConfirmDeleteId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F2B5B] dark:text-[#F4F4F5]">
            Answer Keys &amp; Bubble Sheets
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Create master answer keys and download free offline-scannable OMR bubble sheet PDFs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <GuideToggleButton pageId="answer-keys" />
        </div>
      </header>

      <PageGuide
        pageId="answer-keys"
        title="How Answer Keys & Printable OMR Sheets work"
        steps={[
          'Build a Master Answer Key for your quiz or term exam (Multiple Choice, True/False, or Short Answer).',
          'Download and print free OMR Bubble Sheet PDFs customized with your class section and item count.',
          'Scan answered papers in Smart Scan and sync scores straight into your Class Record.',
        ]}
      />

      {/* Active Class & Term Context Bar */}
      {data.classes && data.classes.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="h-7 w-7" aria-hidden="true" />}
          title="Create a Class Section First"
          description="Set up at least one class section in My Classes so your Answer Keys and printable OMR sheets can link directly to your Class Record."
          actionLabel="Go to My Classes"
          onAction={() => navigate('/classes')}
        />
      ) : (
        <>
          <AnswerKeysContextBar
            sortedClasses={data.sortedClasses}
            activeClassId={data.activeClassId}
            activeQuarter={data.activeQuarter}
            isEditing={Boolean(editorHook.editor)}
            onSelectClass={(id) => void data.handleSelectClass(id)}
            onSelectQuarter={(q) => void data.handleSelectQuarter(q)}
            onStartCreate={editorHook.handleStartCreate}
          />

          {/* Status Feedback Banner */}
          {feedback && (
            <div
              ref={feedback.type === 'error' ? feedbackErrorRef : null}
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-[#15803D] dark:border-emerald-500/25 dark:bg-emerald-950/35 dark:text-[#10B981]'
                  : 'border-red-200 bg-red-50 text-[#CE1126] dark:border-red-500/30 dark:bg-red-950/35 dark:text-[#F87171]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="font-medium">{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Dismiss message"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {editorHook.editor ? (
            <AnswerKeyEditorView
              editor={editorHook.editor}
              activeClass={data.activeClass}
              activeQuarter={data.activeQuarter}
              activeProfile={data.activeProfile}
              quarterCompetencies={data.quarterCompetencies}
              groupedAssessmentOptions={data.groupedAssessmentOptions}
              linkedEditorAssessment={editorHook.linkedEditorAssessment}
              linkedEditorTotalPoints={editorHook.linkedEditorTotalPoints}
              liveTotalPoints={editorHook.liveTotalPoints}
              editorStats={editorHook.editorStats}
              editorShowsGmrcDomains={editorHook.editorShowsGmrcDomains}
              editorDomainTotals={editorHook.editorDomainTotals}
              customCountInput={editorHook.customCountInput}
              bulkInput={editorHook.bulkInput}
              bulkNotice={editorHook.bulkNotice}
              showBulkHelper={editorHook.showBulkHelper}
              saving={editorHook.saving}
              downloadingKeyId={actions.downloadingKeyId}
              editorError={editorHook.editorError}
              invalidItemNumbers={editorHook.invalidItemNumbers}
              editorErrorRef={editorHook.editorErrorRef}
              editorPaneRef={editorHook.editorPaneRef}
              bulkHelperRef={editorHook.bulkHelperRef}
              onCancel={() => editorHook.setEditor(null)}
              onSave={(andDownloadPdf) => void editorHook.handleSave(andDownloadPdf)}
              onUpdateEditor={editorHook.setEditor}
              onClearEditorError={() => editorHook.setEditorError(null)}
              onOpenQuickAssessmentModal={() =>
                editorHook.setShowQuickAssessmentModal(true)
              }
              onSyncLinkedAssessmentHps={() =>
                void editorHook.handleSyncLinkedAssessmentHps()
              }
              onChoiceCountChange={editorHook.handleChoiceCountChange}
              onApplyItemCount={editorHook.handleApplyItemCount}
              onCustomCountInputChange={editorHook.setCustomCountInput}
              onToggleBulkHelper={() => editorHook.setShowBulkHelper((prev) => !prev)}
              onHideBulkHelper={() => editorHook.setShowBulkHelper(false)}
              onBulkInputChange={(val) => {
                editorHook.setBulkInput(val);
                editorHook.setBulkNotice(null);
              }}
              onApplyBulkPaste={editorHook.handleApplyBulkPaste}
              onSetAllPoints={editorHook.handleSetAllPoints}
              onUpdateItem={editorHook.handleUpdateItem}
              onRemoveItem={editorHook.handleRemoveItem}
              onAddSingleItem={editorHook.handleAddSingleItem}
            />
          ) : (
            <AnswerKeysListView
              activeClass={data.activeClass}
              activeQuarter={data.activeQuarter}
              quarterAnswerKeys={data.quarterAnswerKeys}
              assessmentById={data.assessmentById}
              assessmentsByDomainGroup={data.assessmentsByDomainGroup}
              categoryById={data.categoryById}
              downloadingKeyId={actions.downloadingKeyId}
              confirmDeleteId={actions.confirmDeleteId}
              onStartCreate={editorHook.handleStartCreate}
              onStartEdit={editorHook.handleStartEdit}
              onDownloadPdf={(key) => void actions.handleDownloadPdf(key)}
              onOpenInSmartScan={(key) => void actions.handleOpenInSmartScan(key)}
              onOpenManualEntry={(key) => void actions.handleOpenManualEntry(key)}
              onDuplicateKey={(key) => void actions.handleDuplicateKey(key)}
              onRequestDeleteId={actions.setConfirmDeleteId}
              onConfirmDeleteKey={(key) => void actions.handleDeleteKey(key)}
            />
          )}
        </>
      )}

      {/* Quick Create Assessment & Link Modal */}
      {editorHook.showQuickAssessmentModal && data.activeProfile && editorHook.editor && (
        <QuickAssessmentModal
          categories={data.activeProfile.categories}
          isGmrc={data.isGmrc}
          initialTitle={editorHook.editor.title.trim()}
          initialTotalPoints={
            editorHook.liveTotalPoints || editorHook.editor.items.length
          }
          onSave={editorHook.handleCreateAndLinkAssessment}
          onClose={() => editorHook.setShowQuickAssessmentModal(false)}
        />
      )}
    </div>
  );
}

export default AnswerKeysPage;
