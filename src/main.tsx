/// <reference types="vite/client" />
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { seedDefaultData } from './db/database';
import { getOrInitSettings } from './db/repositories';
import { App } from './App';
import './index.css';

async function bootstrap() {
  try {
    await seedDefaultData();
    const settings = await getOrInitSettings();
    document.documentElement.classList.toggle(
      'large-text',
      Boolean(settings.largeText)
    );
    document.documentElement.classList.toggle(
      'dark',
      (settings.theme ?? 'dark') === 'dark'
    );
  } catch (err) {
    console.error('Failed to initialize GuroHelper local database:', err);
  }

  const rootElement = document.getElementById('root');
  if (!rootElement) return;

  createRoot(rootElement).render(
    <StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </StrictMode>
  );
}

void bootstrap();
