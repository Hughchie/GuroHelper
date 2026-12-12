# GuroHelper — Master Build Plan

**App Name:** GuroHelper *(independent teacher productivity tool — not affiliated with or endorsed by DepEd)*  
**Target Platform:** Mobile-friendly Web App (**PWA**) — scan papers with phone camera, manage class records & export Excel on laptop/desktop, works offline.  
**Target Grades:** Elementary & Junior High School (**Grades 1–10**) + fully customizable grading formulas.

---

## 1. Confirmed Product & Architecture Decisions

| Area | Decision |
| :--- | :--- |
| **Platform** | Mobile-friendly PWA (React + TypeScript + Vite + Tailwind CSS + `vite-plugin-pwa`). |
| **Smart Scan** | **Hybrid** — (1) Printable OMR bubble sheets (free, offline) + (2) Optional Vision AI scan for regular/handwritten papers + (3) Snap-All-First / Review-Later queue with tap-to-override. |
| **Storage** | **Local-first** (IndexedDB via Dexie.js + one-click JSON Backup/Restore). UUIDs, timestamps, soft-delete, and repository layer ready for optional cloud sync later. |
| **Grading** | **DepEd Grades 1–10 Presets** (DO 8, s. 2015) + **Custom Grading Formula Engine** (weighted, total points, custom formula expressions, custom brackets). |
| **AI Insights** | **Two-tier** — Free offline rule-based struggling-student detection & comments first; optional opt-in Vision AI & narrative comments later. |

---

## 2. UI/UX Specification ("Calm Institutional" DepEd Colorway)

- **Palette:**
  - Deep DepEd Navy Sidebar: `#0F2B5B`
  - DepEd Royal Blue Primary Actions: `#0038A8`
  - DepEd Sun Gold Active Highlights: `#F59E0B` / `#D97706`
  - Workspace Canvas: `#F8FAFC` + Pure White `#FFFFFF` cards (`#E2E8F0` border)
  - DepEd Crimson Red (`#CE1126`): reserved strictly for failing grades (`< 75`), at-risk badges, wrong scanned items, and destructive actions
  - Emerald (`#15803D`): passing grades & completed steps
  - Soft Ice Blue (`#EFF6FF`): collapsible 3-step instruction banners
- **Navigation:**
  - Persistent collapsible left menu bar on desktop (`256px` / `72px` icon rail) and slide-out left drawer on mobile (`< 768px`) with `[☰]` toggle, left-edge swipe, and 1-tap bottom-right **Scan Paper** FAB.
  - Pinned **Active Class & Quarter Switcher** at the top of the sidebar.
  - **8 Task-Focused Menu Items:** Home, My Classes, Class Record, Answer Keys, Smart Scan, Curriculum & Lessons, Student Insights, Grading & Settings.
- **Guidance & Readability:**
  - Home displays **My Classes Overview** cards + collapsible **4-step Getting Started Checklist**.
  - Every page includes a collapsible 3-step **"How this page works"** banner (dismissible & reopenable via `? Guide`) and friendly empty states.
  - Clear plain English + official DepEd terms with parenthetical hints, `tabular-nums`, `44px+` touch targets, and a **Larger Text** accessibility toggle in Settings.
  - **Adaptive Class Record:** Full spreadsheet table with frozen Student Name column on desktop; clean Component Tabs (`Summary | WW | PT | QA`) with large tap-to-edit student rows + optional `Full Table` toggle on mobile.

---

## 3. Legal & Privacy-by-Design Safeguards

1. **EULA / Terms of Service:** Assistive tool & teacher verification responsibility before official submission, "as-is" limitation of liability, teacher content ownership, acceptable use, Republic of the Philippines governing law.
2. **Privacy Policy (RA 10173 — Philippine Data Privacy Act):** 100% local-first IndexedDB storage on teacher's device, teacher/school as Personal Information Controller (PIC), camera usage disclosure, and one-click permanent local data deletion.
3. **DepEd Non-Affiliation Disclaimer:** No "DepEd" in brand name, no official DepEd seals/logos, prominent non-affiliation disclaimer in onboarding, Settings, and footer.
4. **License Hygiene:** Strictly commercial-friendly open-source dependencies (`MIT`, `Apache-2.0`, `ISC` — **NO GPL/AGPL**) + built-in Open-Source Licenses viewer.
5. **Phase 5 AI Guardrails:** Explicit opt-in consent notice + automatic stripping of student names and LRNs before sending metrics to any external AI provider.

---

## 4. Phased Implementation Roadmap

1. **Phase 0 — Dev Environment & App Shell:** Node.js LTS setup, Vite + React + TypeScript + Tailwind v4 + PWA + Vitest, DepEd Navy left-sidebar shell, Legal onboarding modal, layered page guides.
2. **Phase 1 — Master Class Record & Custom Grading Engine:** School profile, Class management, Male/Female sorted Student Roster + Bulk Paste/CSV Import, DepEd G1–10 presets + official Transmutation Table + safe Custom Formula Builder, Adaptive Class Record + Q1–Q4 Summary.
3. **Phase 2 — DepEd `.xlsx` Export & Backup:** Offline `exceljs` exporter producing DepEd E-Class Record workbooks (Q1–Q4 + Summary + live Excel formulas + custom profile support) and full JSON Backup/Restore.
4. **Phase 3 — Master Answer Key, Printable OMR Sheets & Offline Smart Scanner:** Answer Key editor (MCQ/TF/Short Answer + competency tags), PDF bubble sheet generator (`jspdf`), Snap-All-First / Review-Later offline OMR scanner + tap-to-override review queue.
5. **Phase 4 — Curriculum, Lesson Plans & Free Struggling-Student Insights:** MELCs curriculum organizer, DLL/DLP lesson plan builder, Item Analysis, Competency Mastery, and free rule-based struggling-student remarks.
6. **Phase 5 — Optional AI Module:** Opt-in AI settings (BYOK), handwritten/regular paper Vision AI scanner, and privacy-preserving AI narrative comments.
