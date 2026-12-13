# Built But Unused / Hidden Features (Teacher Demo)

This document tracks features that **already exist in the codebase** (routes, libraries, database tables, and tests) but are **intentionally hidden from the UI** for the teacher demo to keep the app clean and focused.

Nothing listed here has been deleted from the data layer or core logic—every feature can be re-enabled quickly when needed.

---

## 1. Curriculum & Lessons (MELCs Tracker + DLL / DLP Builder)
- **Status:** Hidden from sidebar navigation; route and source files are intact.
- **Kept in codebase:**
  - `src/pages/CurriculumPage.tsx` (still mounted at `/curriculum`)
  - `src/lib/curriculum/melcsPresets.ts`
  - `src/lib/curriculum/lessonPdf.ts`
  - `src/lib/curriculum/__tests__/curriculum.test.ts`
  - IndexedDB tables `competencies` and `lessonPlans` in `src/db/database.ts`
- **Where it was hidden:**
  - `src/components/Layout.tsx` — removed the **Curriculum & Lessons** item from `NAV_GROUPS` (and its unused `BookOpen` icon import).
- **Notes:** Needs updating from legacy MELCs terminology/presets to 2026 Revised K-12 / MATATAG learning competencies before re-exposing.

## 2. MELCs / Competency Mastery UI (Across Other Menus)
- **Status:** Hidden from **Answer Keys** and **Student Insights**; underlying fields & analytics engine remain intact.
- **Kept in codebase:**
  - `AnswerKeyItem.competencyCode` field in `src/types/models.ts` (existing tagged keys keep their data)
  - `computeCompetencyMastery()` in `src/lib/insights/analyzer.ts`
  - The `competencies` tab panel code in `src/pages/InsightsPage.tsx` (lines ~1415+)
- **Where it was hidden:**
  - `src/pages/AnswerKeysPage.tsx` — removed per-item **MELC code** input and `MELC` summary pill badges.
  - `src/pages/InsightsPage.tsx` — hid the **Needs Remediation (MELCs)** KPI card, hid the **Competency Mastery** tab button, removed `MELC:` badges in Item Analysis, and updated subtitle/guide copy.

## 3. Sample OMR Sheet Generator ("Try Sample OMR Sheet")
- **Status:** Removed from **Smart Scan** UI; generator library and tests remain intact.
- **Kept in codebase:**
  - `src/lib/omr/sampleSheet.ts`
  - Used by `src/lib/omr/__tests__/omr.test.ts`
- **Where it was removed:**
  - `src/pages/SmartScanPage.tsx` — removed the **Try Sample OMR Sheet** button, `handleTrySampleSheet`, `sampleGenerating` state, unused `loadImageElement` helper, and camera fallback reference.

## 4. Redundant "+ Create Assessment & Link" Link
- **Status:** Removed (duplicate trigger for the same modal as **New & Link**).
- **Where it was removed:**
  - `src/pages/AnswerKeysPage.tsx` — removed the inline **`+ Create Assessment & Link`** text button above the dropdown while keeping the full-height **`New & Link`** button beside it.

## 5. Auto-Seeded Starter Assessments (`getStarterAssessmentsForClass`)
- **Status:** Disabled on class creation so new classes start with blank Class Record columns; teachers add assessments manually with the `+` button.
- **Kept in codebase:**
  - `getStarterAssessmentsForClass()` in `src/lib/grading/presets.ts` (and its unit test in `src/lib/grading/__tests__/grading.test.ts`).
- **Where it was disabled:**
  - `src/pages/ClassesPage.tsx` — removed `seedStarterAssessmentsForClass()` and its calls in both Single Subject and All Subjects for Section class creation.

## 6. Planned / Future Features (Not Yet Built)
- **Key Stage 1 (K–G1) Descriptive Grading & PACE Form** — DO 015, s. 2026 descriptive scales (`CO/DV/BG` for K, `A–E` + narrative remarks for G1).
- **Senior High School (Grades 11–12) Presets** — Strengthened SHS component weights & Grade 12 SY 2026–2027 transition weights.
- **Attendance Tracking** — Monthly attendance per term (Term 1: Jun–Sep, Term 2: Sep–Dec, Term 3: Jan–Apr) with 12-absence early warning / 20% threshold.
- **Awards & Recognition Helper** — DO 015 alphabetical Academic Excellence list (`GA ≥ 90`, no `FG < 80`, no honor tiers).
- **Legacy Excel Import / Sync** — Importing a teacher's pre-existing class record `.xlsx` file into GuroHelper.
