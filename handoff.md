# GuroHelper — Session Handoff

**Date:** December 13, 2026  
**Repository:** `c:\Projects\GuroHelper` (`Hughchie/GuroHelper`, branch `main`)  
**Latest Commit:** `9b30d4ec` (pushed to `origin/main`, auto-deployed on Vercel)  
**Working Tree:** Clean (no uncommitted changes)

---

## 1. Current State & Verification

- **Tests:** `npm test` — **7/7 test files, 55/55 tests passing** (as of commit `9b30d4ec`).
- **Build:** `npm run build` (`tsc -b && vite build`) — **exits 0**.
- **Deployment:** Live on Vercel from `main`. Note: `vite.config.ts` uses `VitePWA({ registerType: 'autoUpdate' })`, so an already-open browser tab may need a hard refresh (`Ctrl+Shift+R`) or reopen to pick up the latest deployment.

---

## 2. Completed Work (Recent Commits)

1. **DepEd Order No. 015, s. 2026 Compliance & Grading (`43ed2a0e`)**
   - Sub-weighted Excel PS formulas (`ST1 30% / ST2 30% / TE 40%`) and `zero_based` (`MAX(60, ROUND(IG, 0))`) support in `src/lib/export/depedExcel.ts`.
   - `Makabansa` routed to `20/50/30` and starter ST points capped at `<= half of TE` (`20/40` for G4–G6, `25/50` for G7–G10) in `src/lib/grading/presets.ts`.
   - Added `'zero_based'` `transmutationMode` option (`SY 2027–2028+`) alongside `'deped'` (`SY 2026–2027` Adjusted Table) in `src/types/models.ts`, `src/lib/grading/transmutation.ts`, `src/components/CustomFormulaEditor.tsx`, and `src/pages/SettingsPage.tsx`.
   - Updated `DO 8, s. 2015` references to `DO 015, s. 2026` + `DO No. 3, s. 2026` AI validation notice in `src/content/legal.ts`, `src/components/LegalAcceptanceModal.tsx`, `src/components/CustomFormulaEditor.tsx`, and `src/pages/SettingsPage.tsx`.
   - Updated `src/lib/insights/analyzer.ts` to DO 015 descriptor bands (`90–100 / 80–89 / 75–79 / 65–74 / < 65`), `Term` / `T1–T3` phrasing, and `Advancing / Benchmarking / Connecting` wording.

2. **Grade-Aware Auto-Subjects & Legacy DO 8 Preset Cleanup (`29a3e4fd`)**
   - Added `getSubjectsForGradeLevel` in `src/lib/grading/presets.ts` and `src/lib/grading/index.ts`.
   - Added `syncCanonicalPresetsAndCleanLegacy()` in `src/db/database.ts` (called in `seedDefaultData()` and `src/lib/export/backup.ts`) to remove legacy DO 8 presets and remap classes to Revised K-12 presets.
   - Added Single Subject dropdown (+ `Custom Subject...`) and **All Subjects for Section** creator in `src/pages/ClassesPage.tsx`.

3. **Multi-Subject Student Sync (`8e4a15bd`)**
   - Added pre-checked "Also add to other subjects" checkboxes (deduplicated by LRN or normalized name) in `src/pages/ClassesPage.tsx` and `src/components/BulkStudentImportModal.tsx`, plus a **Sync to All Subjects** button on `ClassesPage.tsx`.

4. **Teacher Demo Polish (`43bf3487`)**
   - Fixed `position: fixed` modals getting cut off above the viewport by changing `.animate-page-fade-slide` `animation-fill-mode` from `both` to `backwards` in `src/index.css`.
   - Hid **Curriculum & Lessons** from `src/components/Layout.tsx` sidebar and hid **MELC / Competency Mastery** UI from `src/pages/AnswerKeysPage.tsx` and `src/pages/InsightsPage.tsx` (underlying code kept intact).
   - Removed redundant `+ Create Assessment & Link` link in `src/pages/AnswerKeysPage.tsx` and `Try Sample OMR Sheet` button/handler in `src/pages/SmartScanPage.tsx`.
   - Stopped auto-seeding starter assessments in `src/pages/ClassesPage.tsx` so new classes start blank.
   - Documented all hidden/unused features in `docs/UNUSED_FEATURES.md`.

5. **Per-Photo Vision AI Privacy Header Mask (`31f4cf13`)**
   - Stored individual `maskPercent` per uploaded/captured Vision AI photo in `src/pages/SmartScanPage.tsx`, with `← Prev` / `Next →`, thumbnail strip with mask `%` badges and remove `×`, and `Apply to all` shortcut.

6. **Camera Default Off & Duplicate Paper Guard (`9b30d4ec`)**
   - Set `cameraEnabled` default to `false` in `src/pages/SmartScanPage.tsx` (`visionCameraOpen` was already `false`).
   - Added duplicate `(studentId, effectiveAssessmentId)` detection (`duplicateScanInfo`) in `src/pages/SmartScanPage.tsx` with red border, `Duplicate` badge, inline error message, and single/batch sync blocking.

---

## 3. Known Notes & Environment Quirks

- **Windows PowerShell 5.1:** Use `;` instead of `&&`/`||` when chaining commands.
- **Git in Sandbox:** Run `git add`, `git commit`, `git push`, and `git checkout` with `BypassSandbox: true` (sandbox blocks `.git/index.lock`).
- **Hidden Features:** See `docs/UNUSED_FEATURES.md` for features intentionally hidden for the teacher demo (Curriculum & Lessons, MELC/Competency Mastery).

---

## 4. Next Steps

1. Collect feedback from the teacher demo and prioritize any requested UI/UX adjustments.
2. Decide whether to re-enable or permanently remove the hidden features listed in `docs/UNUSED_FEATURES.md`.
