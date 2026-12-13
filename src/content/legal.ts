export const LEGAL_VERSION = '1.0.0';

export const NON_AFFILIATION_DISCLAIMER =
  'GuroHelper is an independent teacher productivity tool compatible with DepEd Order No. 015, s. 2026 grading guidelines. Not officially affiliated with, endorsed by, or sponsored by the Department of Education (DepEd).';

export const EULA_SECTIONS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: '1. Assistive Tool & Teacher Verification Responsibility',
    body: 'GuroHelper is designed as an assistive productivity application to help teachers organize class rosters, record assessments, compute DepEd-compatible or custom grades, and prepare classroom workflows. Teachers and authorized school personnel remain solely responsible for reviewing, validating, and verifying all computed scores, transmuted grades, remarks, and exported records before official submission to DepEd systems, school heads, parents, or learners.',
  },
  {
    title: '2. "As-Is" Provision & Limitation of Liability',
    body: 'GuroHelper is provided on an "as-is" and "as-available" basis without warranties of any kind, whether express or implied. While reasonable care has been taken to implement DepEd Order No. 015, s. 2026 transmutation tables and grading formulas accurately, the authors and contributors shall not be liable for any direct, indirect, incidental, or consequential damages arising from calculation errors, browser storage loss, device failure, or unverified grade submissions.',
  },
  {
    title: '3. Teacher Content Ownership',
    body: 'You retain 100% ownership and control of all class lists, student records, assessment titles, scores, custom grading formulas, and lesson materials you enter or generate in GuroHelper. GuroHelper claims no intellectual property rights over your teaching data.',
  },
  {
    title: '4. Acceptable Use',
    body: 'You agree to use GuroHelper solely for lawful educational and classroom management purposes, and to handle learner information in accordance with applicable school policies and Philippine privacy regulations. You must not attempt to reverse-engineer, redistribute under misleading official government branding, or use the application in a manner that misrepresents official DepEd endorsement.',
  },
  {
    title: '5. Governing Law',
    body: 'These Terms of Use shall be governed by and construed in accordance with the laws of the Republic of the Philippines, without regard to conflict-of-law principles.',
  },
];

export const PRIVACY_POLICY_SECTIONS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: '1. 100% Local-First Storage (RA 10173 Aligned)',
    body: 'In alignment with the Philippine Data Privacy Act of 2012 (Republic Act No. 10173), GuroHelper operates on a strict local-first architecture. All school profiles, class rosters, Learner Reference Numbers (LRNs), student names, assessment scores, and settings are stored locally inside your browser’s IndexedDB storage on your own device. No student data is transmitted to external servers by default.',
  },
  {
    title: '2. Teacher & School as Personal Information Controller (PIC)',
    body: 'Because your data remains on your device under your sole custody, you (and/or your school, where applicable) act as the Personal Information Controller (PIC) under RA 10173. We encourage securing your device with a screen lock/password, avoiding shared public browsers for live student records, and keeping regular local JSON backups in a safe folder.',
  },
  {
    title: '3. Camera Usage Solely for Paper Scanning',
    body: 'When Smart Scan camera features are used, camera access is requested strictly on-device for capturing and reading answer sheets or student papers. Camera frames stay 100% on your device unless you explicitly opt in to the optional BYOK Vision AI scanner, which applies a Privacy Header Mask over the top Name/LRN region before sending to your chosen AI provider.',
  },
  {
    title: '4. Optional Opt-In BYOK AI with Automatic Name & LRN Stripping',
    body: 'Optional AI features (handwritten paper Vision AI scanning and personalized SF9 narrative remark drafting) require your explicit opt-in consent and your own Bring-Your-Own-Key (BYOK) provider credentials. Calls go directly from your browser to your selected AI provider; GuroHelper automatically strips student names and LRNs before sending metrics, covers paper headers with a Privacy Header Mask, and excludes your API key from exported JSON backups. In alignment with DepEd Order No. 3, s. 2026 and DO 015, s. 2026, AI is strictly assistive—never use AI to determine Final Grades, validate all AI-drafted outputs before use, and disclose AI assistance where required.',
  },
  {
    title: '5. One-Click Permanent Local Data Deletion',
    body: 'You have complete control over your stored records. At any time, you may permanently erase all local GuroHelper data from your browser via Grading & Settings > Legal, Privacy & Data > Delete All Local Data, or by clearing your browser site data.',
  },
];

export const OPEN_SOURCE_LICENSES: ReadonlyArray<{
  name: string;
  version: string;
  license: string;
  purpose: string;
}> = [
  {
    name: 'React',
    version: '19.0.0',
    license: 'MIT',
    purpose: 'Declarative component UI library',
  },
  {
    name: 'React DOM',
    version: '19.0.0',
    license: 'MIT',
    purpose: 'Browser DOM renderer for React',
  },
  {
    name: 'React Router',
    version: '7.2.0',
    license: 'MIT',
    purpose: 'Client-side hash routing for offline PWA navigation',
  },
  {
    name: 'Vite',
    version: '6.2.0',
    license: 'MIT',
    purpose: 'Fast frontend build tool and development server',
  },
  {
    name: 'Tailwind CSS',
    version: '4.0.9',
    license: 'MIT',
    purpose: 'Utility-first styling system',
  },
  {
    name: 'Dexie.js',
    version: '4.0.11',
    license: 'Apache-2.0',
    purpose: 'Local-first IndexedDB database wrapper',
  },
  {
    name: 'dexie-react-hooks',
    version: '1.1.7',
    license: 'Apache-2.0',
    purpose: 'Reactive live queries for React components',
  },
  {
    name: 'Lucide React',
    version: '0.475.0',
    license: 'ISC',
    purpose: 'Clean, accessible vector icons',
  },
  {
    name: 'ExcelJS',
    version: '4.4.0',
    license: 'MIT',
    purpose: 'Offline DepEd-compatible .xlsx spreadsheet generation with live Excel formulas',
  },
  {
    name: 'jsPDF',
    version: '4.2.1',
    license: 'MIT',
    purpose: 'Client-side offline PDF generation for printable OMR bubble sheets',
  },
  {
    name: 'vite-plugin-pwa',
    version: '0.21.1',
    license: 'MIT',
    purpose: 'Offline service worker and PWA web manifest generation',
  },
  {
    name: 'TypeScript',
    version: '5.7.3',
    license: 'Apache-2.0',
    purpose: 'Static type checking across application and grading engine',
  },
  {
    name: 'Vitest',
    version: '3.0.7',
    license: 'MIT',
    purpose: 'Unit testing framework for grading and database verification',
  },
  {
    name: 'fake-indexeddb',
    version: '6.0.0',
    license: 'Apache-2.0',
    purpose: 'In-memory IndexedDB polyfill for automated tests',
  },
];
