# GuroHelper — Session Handoff

# Goal
Build **GuroHelper**, a 100% local-first, mobile-friendly teacher productivity PWA (React 19 + TypeScript + Vite + Tailwind CSS v4 + Dexie/IndexedDB) compatible with **DepEd Order No. 8, s. 2015** (Grades 1–10) plus custom grading formulas, featuring:
- **Phases 0–1:** App shell, legal/RA 10173 safeguards, class & Male/Female roster management, grading engine, and adaptive Class Record.
- **Phase 2:** Offline DepEd `.xlsx` E-Class Record export (`exceljs`) with live formulas and full `.json` backup/restore.
- **Phase 3:** Master Answer Key editor, printable OMR bubble sheet PDFs (`jspdf`), and offline **Snap-All-First, Review-Later** OMR scanner + **Manual Entry (No Photo)** + multi-shaded/cross-out detection.
- **Phases 4–5 (Upcoming):** MELCs Curriculum & DLL/DLP Lesson Builder, free offline Student Insights, and optional opt-in AI module.

---

# Current State
- **Phases 0, 1, 2, and 3 are complete and verified.**
- **UI Theme Updated:** Replaced stark true-black dark mode with **iBU Portal–inspired Filament Zinc Dark Mode** (`#09090B` canvas, `#18181B` cards/modals, `#111114` inner wells/inputs) and softly blended translucent borders (`border-white/[0.07]` in dark mode, `border-slate-200/65` in light mode) across all pages and components.
- **All Automated Checks Passing:**
  - `npx vitest run`: **4 test files, 33/33 tests passed** (`grading.test.ts`: 12, `database.test.ts`: 3, `export.test.ts`: 4, `omr.test.ts`: 14).
  - `npx tsc --noEmit`: **0 errors**.
  - `npm run build`: **0 errors** (1888 modules transformed; `dist/sw.js` precached 14 entries).
- **Live Browser Check:** Verified on `http://localhost:5174/` (note: the dev server background task was later canceled, so restart `npm run dev` in the next session).

---

# Files in Flight
- **None.** All active edits are complete, compiled, and verified.

---

# Changed
### Phase 2 (DepEd `.xlsx` Export & JSON Backup/Restore)
- `package.json`, `package-lock.json` — Installed `exceljs` (`4.4.0`, MIT).
- `vite.config.ts` — Set `workbox.maximumFileSizeToCacheInBytes: 4 * 1024 * 1024` for offline precaching of `exceljs`.
- `src/content/legal.ts` — Added `ExcelJS` and `jsPDF` to `OPEN_SOURCE_LICENSES`.
- `src/types/models.ts`, `src/db/database.ts` — Added `lastExportedAt` to `AppSettings`.
- `src/lib/export/depedExcel.ts` — Offline DepEd E-Class Record `.xlsx` generator (`Q1`–`Q4`, `Summary`, `Transmutation` sheets with live Excel formulas).
- `src/lib/export/backup.ts`, `src/lib/export/index.ts` — Full `.json` backup/restore (`merge` and `replace` modes) with v1 compatibility.
- `src/lib/export/__tests__/export.test.ts` — Unit tests for `.xlsx` export and JSON backup/restore.
- `src/pages/ClassRecordPage.tsx`, `src/pages/HomePage.tsx`, `src/pages/SettingsPage.tsx` — Wired `.xlsx` export, Home checklist Step 4, and JSON backup/restore UI.

### iBU Portal Dark Mode & Blended Borders
- `src/index.css`, `src/components/Layout.tsx`, `src/components/PageGuide.tsx`, `src/components/EmptyState.tsx`, `src/components/LegalAcceptanceModal.tsx`, `src/components/BulkStudentImportModal.tsx`, `src/components/CustomFormulaEditor.tsx`, `src/pages/HomePage.tsx`, `src/pages/ClassesPage.tsx`, `src/pages/ClassRecordPage.tsx`, `src/pages/SettingsPage.tsx`, `src/pages/CurriculumPage.tsx`, `src/pages/InsightsPage.tsx` — Updated dark surfaces to `#09090B` / `#18181B` / `#111114` with softly blended borders and feathered sticky-column shadows.

### Phase 3 (Answer Keys, Printable OMR PDFs, Smart Scan & Manual Entry)
- `package.json`, `package-lock.json` — Installed `jspdf` (`4.2.1`, MIT).
- `src/types/models.ts`, `src/db/database.ts`, `src/db/repositories.ts` — Upgraded Dexie to `version(2)` (`answerKeys`, `scanQueue`), added `ScanFlagReason`, `OmrDetectedQuad`, `entryMode`, and `syncScanItemToClassRecord`.
- `src/lib/omr/layout.ts`, `src/lib/omr/pdfGenerator.ts`, `src/lib/omr/scanner.ts`, `src/lib/omr/sampleSheet.ts`, `src/lib/omr/index.ts` — Built A4 OMR layout spec, printable OMR PDF generator (with pen cross-out instructions), offline tilt-resilient scanner with **`2 shaded (A, B)`** and **`Crossed out A → B?`** detection, `<FlaggedRowCrop>` rect helper, `parseManualAnswerString`, and `buildEmptyManualAnswers`.
- `src/pages/AnswerKeysPage.tsx`, `src/pages/SmartScanPage.tsx` — Built Master Answer Key editor, OMR PDF download, Capture/Review & Sync/Manual Entry (No Photo) tabs, inline cropped bubble-row `<canvas>` previews, sync guardrails, and smooth `scrollIntoView` on errors.
- `src/lib/omr/__tests__/omr.test.ts` — 14 unit tests covering OMR geometry, multi-shaded, crossed-out, `INVALID_OMR_ANSWER`, manual entry, PDF generation, Dexie v2 CRUD, and backup round-trip.

---

# Failed Attempts
- **Sandboxed `npm install`:** `npm install exceljs` failed with `E403 Forbidden` inside the Windows sandbox; resolved by running `npm install` with `BypassSandbox: true`.
- **Headless Edge CDP inside worker sandbox:** `verifier` worker could not launch headless Edge CDP due to sandbox restrictions; resolved by running live UI verification through the `browser` subagent.
- **Initial `tsconfig` `Blob` narrowing:** `typeof Blob !== 'undefined' && source instanceof Blob` failed `tsc -b` narrowing in `src/lib/omr/scanner.ts`; resolved with a `isBlobSource(source): source is Blob` type guard.

---

# Next Step
Start **Phase 4 (Curriculum, Lesson Plans & Free Offline Student Insights)** in `c:\Projects\GuroHelper`:
1. Confirm `npx vitest run`, `npx tsc --noEmit`, and `npm run build` still pass cleanly.
2. Build MELCs Curriculum organizer, DLL/DLP Lesson Plan builder ([CurriculumPage.tsx](file:///c:/Projects/GuroHelper/src/pages/CurriculumPage.tsx)), and free offline rule-based struggling-student alerts, item analysis, and competency mastery ([InsightsPage.tsx](file:///c:/Projects/GuroHelper/src/pages/InsightsPage.tsx)).
