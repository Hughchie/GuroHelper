# GuroHelper — Session Handoff

# Goal
Build **GuroHelper**, a 100% local-first, mobile-friendly teacher productivity PWA (React 19 + TypeScript + Vite + Tailwind CSS v4 + Dexie/IndexedDB) compatible with **DepEd Order No. 8, s. 2015** (Grades 1–10) plus custom grading formulas, featuring:
- **Phases 0–1:** App shell, legal/RA 10173 safeguards, class & Male/Female roster management, grading engine, and adaptive Class Record.
- **Phase 2:** Offline DepEd `.xlsx` E-Class Record export (`exceljs`) with live formulas and full `.json` backup/restore.
- **Phase 3:** Master Answer Key editor, printable OMR bubble sheet PDFs (`jspdf`), and offline **Snap-All-First, Review-Later** OMR scanner + **Manual Entry (No Photo)** + multi-shaded/cross-out detection.
- **Phase 4:** MELCs Curriculum & DLL/DLP Lesson Builder (with DepEd-style PDF export) and free offline Student Insights (Early Warning, Item Analysis, Competency Mastery, and SF9 Report Card Remarks).
- **Phase 5:** Optional opt-in Bring-Your-Own-Key (BYOK) AI module (`fetch`-only, RA 10173 consent, Privacy Header Mask for handwritten Vision AI papers, and anonymized AI SF9 narrative remark drafting).

---

# Current State
- **Phases 0–5, Option 3 (PWA/Deployment Prep), 6.1"/Android Responsiveness, and Vercel Production Deployment are complete and verified.**
- **Live Production URL:** `https://guro-helper.vercel.app` (connected to `Hughchie/GuroHelper` branch `main`, auto-deploying on push; latest pushed commit `4a511d15`).
- **UI Theme Updated:** Replaced stark true-black dark mode with **iBU Portal–inspired Filament Zinc Dark Mode** (`#09090B` canvas, `#18181B` cards/modals, `#111114` inner wells/inputs) and softly blended translucent borders (`border-white/[0.07]` in dark mode, `border-slate-200/65` in light mode) across all pages and components.
- **All Automated Checks Passing:**
  - `npm test` (`vitest run`): **7 test files, 52/52 tests passed** (`grading.test.ts`: 12, `insights.test.ts`: 6, `database.test.ts`: 3, `ai.test.ts`: 7, `curriculum.test.ts`: 6, `omr.test.ts`: 14, `export.test.ts`: 4).
  - `npx tsc --noEmit` / `tsc -b`: **0 errors**.
  - `npm run build`: **0 errors** (1900 modules transformed; main entry chunk reduced to 490.33 kB via route-level code splitting; `dist/sw.js` precached 43 entries / 3684.89 KiB).
- **Browser & Responsive QA Verified:** Verified locally on `http://localhost:5173/` across desktop (`1280x800`) and mobile viewports (`390x844`, `360x800`, `320x711`) with 0 horizontal overflow, single-row swipeable mobile tabs, and 0 console/network errors; live deployment verified on `https://vercel.com/yoch2/guro-helper`.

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

### Phase 4 (MELCs Curriculum, DLL/DLP Lesson Builder & Free Offline Student Insights)
- `src/types/models.ts`, `src/db/database.ts`, `src/db/repositories.ts` — Added `CompetencyStatus`, `Competency`, `LessonPlanType`, `LessonPlanStatus`, `LessonPlanProcedures`, and `LessonPlan`; upgraded Dexie to `version(3)` (`competencies`, `lessonPlans`, included in `clearAllLocalData()`); added `createCompetency`, `bulkCreateCompetencies` (with `skipDuplicateCodes`), `updateCompetency`, `softDeleteCompetency`, `createLessonPlan`, `updateLessonPlan`, `duplicateLessonPlan`, and `softDeleteLessonPlan`.
- `src/lib/export/backup.ts`, `src/pages/SettingsPage.tsx` — Included `competencies` and `lessonPlans` in JSON backup/restore (`merge` and `replace` modes) with `BACKUP_SCHEMA_VERSION = 1` backward compatibility (defaulting missing arrays to `[]`) and updated the restore preview card counts.
- `src/lib/curriculum/melcsPresets.ts`, `src/lib/curriculum/lessonPdf.ts`, `src/lib/curriculum/index.ts` — Built offline Grades 1–10 Q1–Q4 starter MELCs bank (8 DepEd core subjects + custom fallback), bulk MELCs parser (`getStarterMelcsForClass`, `parseBulkMelcsText`), and A4 DepEd-style DLL/DLP PDF generator (`buildLessonPlanPdfDoc`, `downloadLessonPlanPdf`).
- `src/pages/CurriculumPage.tsx`, `src/pages/AnswerKeysPage.tsx` — Built full MELCs Tracker & DLL/DLP Lesson Plans workspace synced with `db.appSettings`, and added `<datalist id="melc-competency-options">` backed by `db.competencies` on `competencyCode` inputs in Answer Keys.
- `src/lib/curriculum/__tests__/curriculum.test.ts` — 6 unit tests covering starter MELCs, bulk parser, DLL/DLP PDF generation, Dexie v3 CRUD, and backup/restore round-trip.
- `src/lib/insights/analyzer.ts`, `src/lib/insights/index.ts`, `src/pages/InsightsPage.tsx` — Built free offline analytics (`computeClassInsights` reusing `computeStudentQuarterGrade`, `computeItemAnalysis`, `computeCompetencyMastery`, and EN/FIL `generateStudentRemark`) and full 4-tab Insights dashboard (Early Warning & Overview, Item Analysis, Competency Mastery, Report Card Remarks).
- `src/lib/insights/__tests__/insights.test.ts` — 6 unit tests covering class insights, item analysis, competency mastery, and EN/FIL report card remarks.

### Phase 5 (Optional Opt-In BYOK AI Module)
- `src/types/models.ts`, `src/db/database.ts`, `src/db/repositories.ts`, `src/lib/export/backup.ts`, `src/content/legal.ts` — Added `AiProvider`, `AiSettings`, `AppSettings.ai`, `createDefaultAiSettings()`, `ScanQueueItem.entryMode` `'vision_ai'` & `aiNotes`, `scanMethod: 'ai'` mapping in `syncScanItemToClassRecord`, API key stripping in JSON backup export/restore, and updated RA 10173 privacy notice text.
- `src/lib/ai/types.ts`, `src/lib/ai/privacy.ts`, `src/lib/ai/client.ts`, `src/lib/ai/visionScanner.ts`, `src/lib/ai/narrativeRemarks.ts`, `src/lib/ai/index.ts` — Zero-dependency (`fetch`-only) BYOK AI core supporting Google Gemini, OpenAI, and OpenAI-Compatible (OpenRouter/Ollama), with `stripPiiFromText`, `buildAnonymizedStudentMetrics`, runtime `assertPayloadContainsNoPii` guard, local `[LEARNER]` re-hydration, `maskImageHeaderDataUrl` privacy header mask, and deterministic local grading via `gradeScannedAnswers`.
- `src/pages/SettingsPage.tsx` — Added **Optional AI (BYOK)** tab (`?tab=ai`) with explicit RA 10173 consent gate, master enable switch, provider presets, API key show/hide, model quick-picks, Base URL support, feature toggles, **Test Connection**, and **Disable & Wipe Key**.
- `src/pages/SmartScanPage.tsx` — Added **Vision AI (Handwritten)** tab with Privacy Header Mask height slider (`0%`–`30%`), live masked preview, batch/camera photo capture, `Vision AI` review badges, `aiNotes` display, and full-paper inspect fallback for flagged items.
- `src/pages/InsightsPage.tsx` — Added privacy-preserving **Draft with AI** / **Draft All with AI** controls, **Preview Anonymized Payload** inspector, and `AI Draft · Verify` badges in Report Card Remarks while keeping offline template remarks intact.
- `src/lib/ai/__tests__/ai.test.ts` — 7 unit tests covering consent/localhost rules, PII stripping & leak-blocking assertions, anonymized metrics, Gemini/OpenAI/Compatible HTTP client & error mapping, Vision AI response parsing + local grading, zero-PII SF9 remark drafting, JSON backup key sanitization, `scanMethod: 'ai'` sync, and local data wipe.

### Post-Phase-5 UI & BYOK Fixes
- `src/components/LegalDocumentModal.tsx` *(new)*, `src/components/LegalAcceptanceModal.tsx`, `src/pages/SettingsPage.tsx` — Replaced inline dropdown/tabbed legal policy viewers with centered popup modals rendered via `createPortal(..., document.body)`. Start-screen agreement modal shows only **Terms of Use (EULA)** and **Privacy Policy (RA 10173)** via `docs={['eula', 'privacy']}`; Settings retains all three including **Open-Source Licenses**.
- `src/pages/SettingsPage.tsx` — Fixed squished **Local Backup & Restore (.json)** card layout by switching from `sm:flex-row` to `xl:flex-row` with `min-w-0 flex-1`.
- `src/db/database.ts`, `src/lib/ai/client.ts`, `src/lib/ai/__tests__/ai.test.ts` — Updated default Google Gemini model to `gemini-3.5-flash-lite` (replacing retired `gemini-2.5-flash`).
- `src/pages/SmartScanPage.tsx` — Replaced `<input type="file" capture="environment">` in **Vision AI (Handwritten)** with a live inline `getUserMedia` camera viewfinder featuring a dashed **Privacy Mask Zone** overlay and **Snap Photo** frame capture.

### Option 3: Final Polish & Deployment Prep
- `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png`, `public/apple-touch-icon.png` — Generated properly sized PWA & Apple Touch PNG icons from `public/logo-gh.png`.
- `index.html`, `vite.config.ts` — Added `viewport-fit=cover`, media-aware `theme-color`, iOS/mobile PWA meta tags, `apple-touch-icon`, separate `any` / `maskable` manifest icons, and `id` / `scope` / `categories` manifest fields.
- `src/App.tsx` — Added route-level `React.lazy` + `Suspense` code-splitting for secondary pages while keeping `HomePage` eager for fast initial load.
- `src/components/Layout.tsx` — Switched brand icon to `/pwa-192x192.png`, added safe-area bottom insets, hid the mobile floating **Scan Paper** FAB on `/smart-scan`, and added live **Offline** indicator badges plus PWA **Install App** (`beforeinstallprompt`) triggers.
- `vercel.json`, `public/_headers`, `.gitignore`, `README.md` — Added static deployment security/PWA cache configs for Vercel, Cloudflare Pages, and Netlify, plus project documentation.
- `src/index.css`, `src/components/Layout.tsx`, `src/components/LegalAcceptanceModal.tsx`, `src/components/LegalDocumentModal.tsx`, `src/components/BulkStudentImportModal.tsx`, `src/components/CustomFormulaEditor.tsx`, `src/pages/ClassRecordPage.tsx`, `src/pages/CurriculumPage.tsx`, `src/pages/InsightsPage.tsx`, `src/pages/SettingsPage.tsx`, `src/pages/SmartScanPage.tsx` — Tuned UI for 6.1" displays (`360px`–`393px`) and varied Android screen/scaling sizes (`320px`–`430px`): added `touch-action: manipulation`, `.no-scrollbar`, `dvh` heights, `overscroll-y-contain`, `env(safe-area-inset-top)`, untruncated `360px` header, single-row swipeable mobile tabs, and compact Class Record sticky columns.

### Deployment & First-Launch Legal UX Fixes
- `.gitignore` (commit `5c0dd85c`) — Added `node_modules/` and `dist/` and untracked them from git (`git rm -r --cached`) so Linux CI/Vercel builds perform a clean `npm install` with executable `.bin` shims.
- `src/components/LegalAcceptanceModal.tsx` (commit `4a511d15`) — Rendered the full **Terms of Use (EULA) — v1.0.0** and **Privacy Policy (RA 10173)** inline and open by default inside the non-skippable first-launch modal (removing the separate "Read" popup buttons while keeping Open-Source Licenses in Settings only).

---

# Failed Attempts
- **Sandboxed `npm install`:** `npm install exceljs` failed with `E403 Forbidden` inside the Windows sandbox; resolved by running `npm install` with `BypassSandbox: true`.
- **Headless Edge CDP inside worker sandbox:** `verifier` worker could not launch headless Edge CDP due to sandbox restrictions; resolved by running live UI verification through the `browser` subagent.
- **Initial `tsconfig` `Blob` narrowing:** `typeof Blob !== 'undefined' && source instanceof Blob` failed `tsc -b` narrowing in `src/lib/omr/scanner.ts`; resolved with a `isBlobSource(source): source is Blob` type guard.
- **Vercel Linux build `BUILD_UTILS_SPAWN_126` (`/vercel/build/node_modules/.bin/tsc: Permission denied`):** Caused by Windows-committed `node_modules/` tracked in git; resolved in `5c0dd85c` by adding `node_modules/` and `dist/` to `.gitignore` and untracking them from git.
- **Vite dev HMR miss on `InsightsPage.tsx`:** Simultaneous edits to 4 page files caused Vite's dev watcher to miss `InsightsPage.tsx`; resolved by updating its file timestamp and re-verifying after a full reload.

---

# Next Step
1. **Real-Device Android Testing** on `https://guro-helper.vercel.app`:
   - Install PWA via Chrome (**⋮ → Install app**), verify offline reload in Airplane Mode, test Smart Scan camera capture (OMR & Vision AI) over HTTPS, and verify DepEd `.xlsx` export.
2. **Optional Commit of `docs/HANDOFF.md`** when starting the next session.
3. **v1.1 Enhancement (Deferred):** See **Possible Future Features** below.

---

# Possible Future Features
- **External `.xlsx` / `.csv` Class Record Importer:** Allow teachers to upload existing DepEd E-Class Record `.xlsx` files or custom `.xlsx`/`.csv` gradebooks, auto-detect standard DepEd/GuroHelper layouts or use a flexible column-mapping preview, and sync students, assessments, and scores into GuroHelper.
