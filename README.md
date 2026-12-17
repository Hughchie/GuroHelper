# GuroHelper

An offline-first Progressive Web App that automates DepEd E-Class Record grading, OMR & Vision AI paper scanning, and SF9/MPS Excel exports for Filipino teachers—running 100% locally in the browser with zero backend required.

**Live Demo:** [https://guro-helper.vercel.app/](https://guro-helper.vercel.app/)

> *Disclaimer: GuroHelper is an independent teacher productivity tool and is not officially affiliated with or endorsed by the Department of Education (DepEd).*

---

## Key Features

- **DepEd Order No. 015, s. 2026 Grading Engine:** Supports the Revised K–12 / MATATAG 3-Term (`Term 1`–`Term 3`) E-Class Record across Grades 1–10 with official 2026 weighting profiles (Core 20/50/30, Applied 20/60/20, GMRC/Values Education 20/50/30), sub-weighted Examinations (`ST1 30% / ST2 30% / TE 40%`), both SY 2026–2027 Adjusted and SY 2027–2028+ Zero-Based transmutation tables, DO 015 descriptors, and custom grading formulas.
- **OMR & Vision AI Smart Scan with Privacy Masking:** Generate printable A4 OMR bubble sheet PDFs and grade them offline via rear camera or batch photo upload with tilt-resilient fiducial detection, multi-shaded/cross-out guardrails, duplicate paper detection, and Manual Entry (No Photo). Optional BYOK Vision AI (Gemini, OpenAI, or OpenAI-compatible/Ollama) transcribes handwritten papers with a per-photo **Privacy Header Mask** that redacts student names/LRNs before any image leaves the browser.
- **Automated SF9 / MPS Excel Exports & Backups:** Export ready-to-submit `.xlsx` E-Class Records (`TERM 1`, `TERM 2`, `TERM 3`, `FINAL GRADES`, and `HELPER` sheets with live Excel formulas), multi-subject section ZIP bundles, and full offline `.json` database backups.
- **Offline-First PWA Architecture:** All class rosters, scores, answer keys, and scan queues persist locally in IndexedDB via Dexie with full offline support through a bundled service worker (`vite-plugin-pwa`).

---

## Screenshots

<!-- Replace the placeholder paths below with your captured screenshots -->
| Class Record & Grading | Smart Scan (OMR & Vision AI) |
| --- | --- |
| ![Class Record Screenshot](docs/screenshots/class-record.png) | ![Smart Scan Screenshot](docs/screenshots/smart-scan.png) |

| Student Insights & SF9 Remarks | Excel Export & Offline Backup |
| --- | --- |
| ![Student Insights Screenshot](docs/screenshots/insights.png) | ![Export Screenshot](docs/screenshots/export.png) |

---

## Tech Stack

- **Frontend:** React 19, TypeScript 5.7, React Router 7, Tailwind CSS v4, Lucide Icons
- **Local-First Storage:** Dexie 4 (IndexedDB) + `dexie-react-hooks`
- **Document & Media Generation:** ExcelJS (`.xlsx` with live formulas), jsPDF (printable A4 OMR sheets & PDFs), JSZip (multi-subject bundles)
- **Build & PWA:** Vite 6, `vite-plugin-pwa`
- **Testing:** Vitest 3, `fake-indexeddb`

---

## Project Structure

```text
src/
├── pages/                  # Route-level views (ClassRecordPage, SmartScanPage, AnswerKeysPage, InsightsPage, etc.)
├── components/             # Reusable UI components & feature modules
│   └── smart-scan/         # Modular Smart Scan tabs, modals, crop preview, and custom hooks
├── db/                     # Dexie IndexedDB schema, migrations, and repository CRUD helpers
├── lib/                    # Pure domain logic & engines
│   ├── grading/            # DepEd DO 015 transmutation, weighted averages, and descriptor calculations
│   ├── omr/                # Fiducial detection, bubble sheet layout, OMR scanner, and PDF generator
│   ├── ai/                 # Optional BYOK Vision AI client, privacy header masking, and SF9 remark drafting
│   ├── export/             # DepEd .xlsx workbook generator, ZIP bundler, and JSON backup/restore
│   ├── insights/           # Early-warning alerts, item analysis, and bilingual SF9 remarks
│   └── hooks/              # Shared React hooks
└── types/                  # TypeScript domain models
```

---

## Local Setup & Testing

```bash
# Install dependencies
npm install

# Start the development server
npm run dev

# Run the unit test suite
npm test

# Type-check and build for production (outputs to dist/)
npm run build
```

Other useful scripts:
- `npm run test:watch` — Run Vitest in interactive watch mode.
- `npm run preview` — Preview the production build locally.
