import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/database';
import { Layout } from './components/Layout';
import { LegalAcceptanceModal } from './components/LegalAcceptanceModal';
import { GradeLevelOnboardingModal } from './components/GradeLevelOnboardingModal';
import { HomePage } from './pages/HomePage';

const ClassesPage = lazy(() =>
  import('./pages/ClassesPage').then((m) => ({ default: m.ClassesPage }))
);
const ClassRecordPage = lazy(() =>
  import('./pages/ClassRecordPage').then((m) => ({ default: m.ClassRecordPage }))
);
const AnswerKeysPage = lazy(() =>
  import('./pages/AnswerKeysPage').then((m) => ({ default: m.AnswerKeysPage }))
);
const SmartScanPage = lazy(() =>
  import('./pages/SmartScanPage').then((m) => ({ default: m.SmartScanPage }))
);
const CurriculumPage = lazy(() =>
  import('./pages/CurriculumPage').then((m) => ({ default: m.CurriculumPage }))
);
const InsightsPage = lazy(() =>
  import('./pages/InsightsPage').then((m) => ({ default: m.InsightsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[40vh] items-center justify-center p-6"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 text-sm font-medium text-slate-600 shadow-xs dark:border-white/[0.08] dark:bg-[#111114] dark:text-zinc-300">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-[#0038A8] border-t-transparent dark:border-[#38BDF8] dark:border-t-transparent"
        />
        <span>Loading page...</span>
      </div>
    </div>
  );
}

export function App() {
  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);

  useEffect(() => {
    document.documentElement.classList.toggle(
      'large-text',
      Boolean(settings?.largeText)
    );
    document.documentElement.classList.toggle(
      'dark',
      (settings?.theme ?? 'dark') === 'dark'
    );
  }, [settings?.largeText, settings?.theme]);

  return (
    <>
      <Layout>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/classes" element={<ClassesPage />} />
            <Route path="/class-record" element={<ClassRecordPage />} />
            <Route path="/answer-keys" element={<AnswerKeysPage />} />
            <Route path="/smart-scan" element={<SmartScanPage />} />
            <Route path="/curriculum" element={<CurriculumPage />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Layout>
      <LegalAcceptanceModal />
      <GradeLevelOnboardingModal />
    </>
  );
}

export default App;
