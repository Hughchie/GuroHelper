# GuroHelper — Session Handoff & Continuation Guide

**Workspace Folder:** `c:\Projects\GuroHelper` *(renamed from `c:\Projects\Teacher-Proj` after Phase 0–1)*  
**App Name:** **GuroHelper** *(independent teacher productivity PWA — not affiliated with or endorsed by DepEd)*  
**Master Roadmap:** [PLAN.md](file:///c:/Projects/GuroHelper/docs/PLAN.md)

---

## 1. Confirmed Product & Architecture Decisions

- **Platform:** Mobile-friendly Web App (**PWA**) — React 19 + TypeScript + Vite + Tailwind CSS v4 + `vite-plugin-pwa`. Phone-first for scanning; desktop/tablet-friendly for spreadsheet class records and `.xlsx` exports.
- **Storage:** **100% Local-First** via IndexedDB (`dexie` + `dexie-react-hooks`). All entities use UUIDs (`crypto.randomUUID()`), ISO timestamps (`createdAt`, `updatedAt`), soft-deletes (`deletedAt: string | null`), and `syncStatus: 'local' | 'pending' | 'synced'` so optional cloud sync can be added later.
- **Target DepEd Scope:** **Elementary & Junior High School (Grades 1–10)** presets per DepEd Order No. 8, s. 2015 **plus** a fully customizable grading formula engine.
- **Smart Scan (Planned Phase 3 & 5):** **Hybrid** — (1) Printable OMR bubble sheets (100% free & offline) + (2) Optional opt-in Vision AI scan for regular/handwritten papers + (3) **Snap-All-First, Review-Later** queue with tap-to-override.
- **Struggling-Student Insights (Planned Phase 4 & 5):** Two-tier — free offline rule-based alerts, item analysis, and competency mastery first; optional opt-in AI narrative comments later.

---

## 2. Completed Work Inventory (Phases 0 & 1 + UI Polish)

### Environment & PWA Scaffold
- **Node.js LTS (`26.15.0`)** installed at `C:\Program Files\nodejs\`.
- Config & manifest: `package.json`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `vite.config.ts`, `index.html`, `public/icon.svg`, and generated Nano Banana logo at `public/logo-gh.png`.

### Local Database & Grading Engine
- `src/types/models.ts` — Core entity interfaces (`SchoolProfile`, `AppSettings` with `theme?: ThemeMode`, `GradingProfile`, `ClassSection`, `Student`, `Assessment`, `Submission`).
- `src/db/database.ts` — Dexie v1 schema (`GuroHelperDB`), `seedDefaultData()` (seeds 3 DepEd G1–10 presets + singleton `AppSettings`), `clearAllLocalData()`.
- `src/db/repositories.ts` — CRUD & soft-delete helpers (`getOrInitSettings`, `updateSettings`, `saveSchoolProfile`, class/student/assessment/submission/profile repositories).
- `src/lib/grading/transmutation.ts` — Canonical DepEd Order No. 8, s. 2015 41-bracket table (`DEPED_TRANSMUTATION_TABLE`), `transmuteDepEd`, `transmuteCustom`, `applyTransmutation`.
- `src/lib/grading/formulaParser.ts` — Safe recursive-descent math expression parser (no `eval` / `new Function`): `validateFormulaExpression`, `evaluateFormulaExpression`.
- `src/lib/grading/presets.ts` — 3 DepEd G1–10 presets (`30/50/20`, `40/40/20`, `20/60/20`, passing grade `75`).
- `src/lib/grading/calculator.ts` & `src/lib/grading/index.ts` — `computeStudentQuarterGrade`, `computeStudentFinalSummary`.
- Unit tests: `src/lib/grading/__tests__/grading.test.ts` (12 tests) and `src/db/__tests__/database.test.ts` (3 tests, including theme persistence).

### UI Shell, Legal Safeguards & Pages
- `src/index.css` — Tailwind v4 `@custom-variant dark (&:where(.dark, .dark *));`, DepEd variables, **True Black Dark Mode** body (`#000000`), `color-scheme: light/dark`, themed `<select>`/`<option>`/`.sidebar-select`, dark `<input type="range">` sliders, dark scrollbars (`*` + `.sidebar-scroll`), `tabular-nums`, `html.large-text` (`18px`), and animations (`pageFadeSlide`, `activeBarGrow`, `navItemPop`).
- `src/main.tsx` & `src/App.tsx` — Seeds defaults, reactively syncs `html.dark` and `html.large-text` from `appSettings`, mounts `HashRouter` routes + `Layout` + `LegalAcceptanceModal`.
- `src/components/Layout.tsx` — Persistent collapsible left sidebar (`w-64` / `w-[72px]`) + animated mobile slide-out drawer (with `[☰]` + left-edge swipe) + mobile `"Scan Paper"` FAB, pinned **Active Class & Quarter Switcher**, **8 task-focused menu items** (`Home`, `My Classes`, `Class Record`, `Answer Keys`, `Smart Scan`, `Curriculum & Lessons`, `Student Insights`, `Grading & Settings`), Nano Banana `/logo-gh.png` logo, iBU-style desktop top utility bar with Sun/Moon Dark Mode toggle, and DepEd Non-Affiliation footer.
- `src/content/legal.ts` & `src/components/LegalAcceptanceModal.tsx` — First-launch EULA, RA 10173 Privacy Policy, DepEd Non-Affiliation Disclaimer, and Open-Source Licenses list.
- `src/components/PageGuide.tsx` & `src/components/EmptyState.tsx` — Collapsible 3-step `"How this page works"` banners (`? Guide` toggle) and friendly empty states.
- `src/pages/HomePage.tsx` — **Start Here: Quick 4-Step Setup** hero card placed at the very top when `< 4` steps complete (`START HERE` badge, `DO THIS NEXT` highlight), iBU Portal–inspired 4-card At-a-Glance KPI strip, and **My Classes Overview** grid.
- `src/pages/ClassesPage.tsx` & `src/components/BulkStudentImportModal.tsx` — Class CRUD, DepEd Male/Female alphabetical roster, single student CRUD, and Mixed/Split Bulk Paste/CSV import with live preview.
- `src/pages/ClassRecordPage.tsx` — Adaptive Class Record (full horizontal DepEd spreadsheet on desktop with frozen Student Name column, Male/Female dividers, HPS row, inline scores + `EX` toggle; component tabs `Summary | WW | PT | QA` + `Full Table` toggle on mobile), Q1–Q4 Summary view, and `Export DepEd .xlsx (Phase 2)` button ready to wire up.
- `src/pages/SettingsPage.tsx` & `src/components/CustomFormulaEditor.tsx` — School Profile form, DepEd presets + Custom Formula Builder + Transmutation Table reference, Display & Accessibility (Light/True-Black Dark Mode cards, Larger Text toggle, Reset Guides), and Legal/Privacy/Delete-All-Data (`DELETE` confirmation).
- Phase 3–4 Preview Pages: `src/pages/AnswerKeysPage.tsx`, `src/pages/SmartScanPage.tsx`, `src/pages/CurriculumPage.tsx`, `src/pages/InsightsPage.tsx`.

---

## 3. Locked-In Design, Theme & Legal Rules (Do Not Regress)

1. **Dual Theme Palette:**
   - **Light Mode:** Calm Institutional DepEd colorway — `#0F2B5B` Navy sidebar, `#0038A8` Royal Blue actions, `#F59E0B`/`#D97706` Gold active highlights, `#F8FAFC`/`#FFFFFF` canvas/cards, `#CE1126` semantic Red (`< 75` / alerts), `#15803D` Emerald pass, `#EFF6FF` guide banners.
   - **Dark Mode (User Requirement: True Black):** `#000000` canvas, `#050505` sidebar, `#0D0D0D` cards/modals/frozen columns, `#141414` inner panels, `neutral-800` borders, `#F59E0B` Gold active highlights, and `color-scheme: dark` with dark `<select>`/`<option>`, dark sliders, and dark scrollbars. Never reintroduce blue-slate dark hexes (`#0B1220`, `#131C2E`, `#0F172A`) or white native dropdowns/scrollbars.
2. **UX & Readability:** Keep all 8 menus on the left sidebar, mobile drawer + Scan FAB, collapsible 3-step `PageGuide` on every page, `44px+` tap targets, `tabular-nums`, and plain English paired with DepEd terms.
3. **Legal & License Hygiene:**
   - Strictly **MIT / Apache-2.0 / ISC** dependencies ONLY (zero GPL/AGPL). Update `OPEN_SOURCE_LICENSES` in `src/content/legal.ts` whenever adding runtime packages.
   - Independent branding only (no `"DepEd"` in brand name, no official DepEd seals/logos, keep `NON_AFFILIATION_DISCLAIMER`).
   - Phase 5 AI must remain opt-in with explicit consent and automatic student name/LRN stripping.

---

## 4. Immediate First Step in the Next Chat

Before installing Phase 2 packages, run verification in `c:\Projects\GuroHelper` to confirm the UI Polish + True Black Dark Mode edits pass cleanly *(the folder was renamed right as the previous chat finished editing `SettingsPage.tsx` / `ClassRecordPage.tsx`)*:

```powershell
npx vitest run
npx tsc --noEmit
npm run build
```

---

## 5. Next Phase to Build: Phase 2 — DepEd `.xlsx` Export & Offline JSON Backup/Restore

1. **Install `exceljs`** (`MIT` license):
   - Run `npm install exceljs` in `c:\Projects\GuroHelper` (remember Windows sandbox rules: try sandboxed first; if blocked by network, retry `npm install exceljs` with `BypassSandbox: true`).
   - Add `exceljs` to `OPEN_SOURCE_LICENSES` in `src/content/legal.ts`.
2. **Build DepEd E-Class Record `.xlsx` Exporter (`src/lib/export/depedExcel.ts`)**:
   - **Transmutation Lookup Sheet (`Transmutation`)**: Hidden or clean reference sheet containing the 41 DepEd brackets (`DEPED_TRANSMUTATION_TABLE`) so quarterly sheets can compute live Excel transmuted grades via formula (e.g., `INDEX/MATCH` or `LOOKUP` — verify formula compatibility in ExcelJS).
   - **Quarterly Worksheets (`Q1`, `Q2`, `Q3`, `Q4`)**:
     - DepEd-compatible header block populated from `SchoolProfile` (Region, Division, School Name, School ID, School Year, Teacher Name, Grade & Section, Subject, Quarter).
     - Alphabetical **MALE** and **FEMALE** learner sections (No., Learner Name, LRN).
     - Component columns (`WW`, `PT`, `QA`, or custom profile categories) with individual assessment titles/dates and **HPS row**.
     - **Live Excel Formulas**: `Total` (`SUM`), `PS` (`Total / HPS * 100` handling `0` / excused cells safely), `WS` (`PS * Weight`), `Initial Grade`, and `Quarterly (Transmuted) Grade` (supporting DepEd table, direct percentage, or custom brackets).
     - Clean cell styling (DepEd Navy/Blue headers, borders, number formats `0.00`, conditional/styled red highlights for `< passingGrade`, auto-column widths, frozen name/header panes).
     - Notice/footer note acknowledging independent compatibility with DepEd Order No. 8, s. 2015.
   - **Summary of Quarterly Grades Sheet (`Summary`)**: Pulls `Q1`–`Q4` transmuted grades via cross-sheet formulas, computes `Final Grade` (`AVERAGE` when all 4 quarters exist), and outputs `"PASSED"` / `"FAILED"` via Excel `IF` formula.
3. **Wire Export Into UI**:
   - Replace the Phase 2 placeholder notice on `Export DepEd .xlsx` in `src/pages/ClassRecordPage.tsx` with real `.xlsx` download (including loading state & toast feedback, plus persisting `lastExportedAt` or a checklist completion flag in `AppSettings` so Step 4 of the Home `Start Here` checklist marks complete automatically!).
   - Add a quick `Export .xlsx` action on class cards in `src/pages/HomePage.tsx` (or quick export shortcut).
4. **Build Full JSON Backup & Restore (`src/lib/export/backup.ts` + UI in `src/pages/SettingsPage.tsx`)**:
   - Export all Dexie tables (`schoolProfiles`, `appSettings`, `gradingProfiles`, `classes`, `students`, `assessments`, `submissions`) into a versioned `.json` backup file (`gurohelper-backup-YYYY-MM-DD.json`).
   - Import/Restore `.json` backup with schema validation, summary preview (how many classes/students/scores will be restored), and clear merge-or-replace confirmation inside `SettingsPage.tsx` → **Legal, Privacy & Data** tab.
5. **Verify Phase 2**:
   - Add Vitest unit tests in `src/lib/export/__tests__/export.test.ts` verifying workbook sheet names (`Q1`–`Q4`, `Summary`, `Transmutation`), Male/Female alphabetical order, live Excel formula strings, custom grading profile column adaptation, and JSON backup/restore round-trip integrity.
   - Run `npx vitest run`, `npx tsc --noEmit`, and `npm run build` with 0 errors.

---

## 6. Future Phases After Phase 2
- **Phase 3:** Master Answer Key editor (`MCQ`, `T/F`, `Short Answer` + competency tags), Printable OMR Bubble Sheet PDF generator (`jspdf`, MIT), and Snap-All-First / Review-Later offline OMR camera scanner + tap-to-override review queue.
- **Phase 4:** MELCs Curriculum organizer, DLL/DLP Lesson Plan builder, Item Analysis, Competency Mastery, and free offline rule-based struggling-student comments.
- **Phase 5:** Optional opt-in AI module (BYOK Vision AI paper scanner + privacy-safe narrative comments with automatic student name & LRN stripping).
