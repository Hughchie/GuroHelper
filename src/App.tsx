import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/database';
import { Layout } from './components/Layout';
import { LegalAcceptanceModal } from './components/LegalAcceptanceModal';
import { HomePage } from './pages/HomePage';
import { ClassesPage } from './pages/ClassesPage';
import { ClassRecordPage } from './pages/ClassRecordPage';
import { AnswerKeysPage } from './pages/AnswerKeysPage';
import { SmartScanPage } from './pages/SmartScanPage';
import { CurriculumPage } from './pages/CurriculumPage';
import { InsightsPage } from './pages/InsightsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);

  useEffect(() => {
    document.documentElement.classList.toggle(
      'large-text',
      Boolean(settings?.largeText)
    );
    document.documentElement.classList.toggle(
      'dark',
      settings?.theme === 'dark'
    );
  }, [settings?.largeText, settings?.theme]);

  return (
    <>
      <Layout>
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
      </Layout>
      <LegalAcceptanceModal />
    </>
  );
}

export default App;
