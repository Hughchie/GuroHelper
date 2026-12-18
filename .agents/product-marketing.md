# Product Marketing Context — GuroHelper

**Document version:** v1
**Last updated:** 2026-12-14

## Product Overview
**One-liner:** A 100% local-first, offline-capable class record, OMR smart scanner, and DepEd Order No. 015, s. 2026 E-Class Record app built for Filipino teachers.
**What it does:** GuroHelper lets Grades 1–10 teachers manage class rosters, compute 3-Term Revised K–12 (MATATAG) grades, scan bubble-sheet or handwritten papers offline or via masked BYOK Vision AI, generate bilingual (English/Filipino) SF9 report card remarks, and export live-formula DepEd `.xlsx` E-Class Records directly from their phone or laptop—all stored locally in IndexedDB with zero accounts or servers.
**Product category:** Teacher Productivity & Mobile Class Record / Grading Tool (PWA & Android App)
**Product type:** Local-First Progressive Web App (PWA) & Mobile App
**Business model:** Free local-first core tool (no ads, no account required); optional Bring-Your-Own-Key (BYOK) AI where teachers connect their own Gemini, OpenAI, or Ollama key.

## Target Audience
**Target users:** Filipino public and private school teachers (Elementary Grades 1–6 and Junior High Grades 7–10) handling multiple sections and subjects under the 2026 Revised K–12 (MATATAG) Trimester system.
**Decision-makers:** Individual classroom teachers adopting the tool on their own Android phone, iPhone/iPad, or school laptop; department heads / master teachers reviewing exported `.xlsx` E-Class Records.
**Primary use case:** Recording Written Work, Performance Tasks, and Examinations (ST1, ST2, TE) across Terms 1–3, checking papers quickly without school Wi-Fi, and exporting ready-to-submit DepEd `.xlsx` files.
**Jobs to be done:**
- Compute accurate DO 015, s. 2026 grades and transmutations without wrestling with broken spreadsheet formulas on a phone.
- Check quizzes and seatwork quickly using printable OMR bubble sheets or masked handwritten scans, then sync scores straight to the Class Record.
- Draft clear, compassionate English or Filipino SF9 report card remarks and spot at-risk learners early before Term ends.
**Use cases:**
- Adding a full Grade 7 section across all Revised K–12 subjects in one click and syncing the student roster across every subject.
- Scanning OMR answer sheets offline in a classroom with zero signal, catching multi-shaded or crossed-out bubbles and duplicate papers before syncing.
- Exporting a 5-sheet DepEd `.xlsx` E-Class Record (`TERM 1`, `TERM 2`, `TERM 3`, `FINAL GRADES`, `HELPER`) or sharing it via iOS Share Sheet / Android Downloads.

## Personas
| Persona | Cares about | Challenge | Value we promise |
|---|---|---|---|
| Public School Subject Teacher (4–7 sections) | Fast encoding, zero spreadsheet formula errors, offline reliability in faculty rooms | Slow or zero school Wi-Fi, encoding the same 40+ learners per subject, checking papers until midnight | One-tap All Subjects for Section + Multi-Subject Sync, offline OMR Smart Scan, and instant `.xlsx` export |
| Elementary Class Adviser (G1–G6) | Clean DO 015 compliance (`Makabansa`, `GMRC`, `Reading & Literacy`), readable SF9 remarks | Manual transmutation checks and writing personalized EN/FIL SF9 remarks for dozens of pupils | Built-in 2026 Revised K–12 profiles, automatic descriptors, and offline bilingual SF9 remark templates |
| Tech-Cautious Teacher / Privacy Coordinator | RA 10173 student data safety, DepEd Order No. 3, s. 2026 AI compliance | Worried about uploading student names, LRNs, and grades to unknown cloud servers | 100% IndexedDB local storage, zero backend server, camera-off default, and per-photo Privacy Header Mask for optional BYOK AI |

## Problems & Pain Points
**Core problem:** Teachers spend late nights manually checking papers, re-encoding student lists across spreadsheets, and fixing broken Excel transmutation formulas—often in classrooms or homes with spotty internet.
**Why alternatives fall short:**
- Desktop Excel templates are painful to pinch-and-zoom on a phone during class and break easily when rows are inserted or copied.
- Cloud gradebooks require logins, subscriptions, and steady internet, while uploading student names and LRNs to third-party servers raises RA 10173 data-privacy worries.
- Generic scanner apps don't understand DepEd DO 015 sub-weights (`ST1 30% / ST2 30% / TE 40%`), alphabetical `1..N` learner numbering, or Philippine school workflows.
**What it costs them:** Hours of unpaid evening/weekend work ("puyat"), manual transcription errors, and stress before E-Class Record and SF9 submission deadlines.
**Emotional tension:** Exhaustion from checking and encoding at night, plus anxiety over losing records or leaking student data.

## Competitive Landscape
**Direct:** Generic mobile gradebooks / teacher assistant apps — fall short because they use US/generic grading scales instead of DepEd Order No. 015, s. 2026 (MATATAG 3-Term Trimester) weights and transmutation tables.
**Secondary:** Manual Excel / Google Sheets E-Class Record templates — fall short because they are hard to use on a mobile phone, lack OMR/Vision paper scanning, and require copying student rosters sheet by sheet.
**Indirect:** Paper class records + red-pen manual checking — falls short because every quiz score must be tallied, transmuted, and re-typed by hand.

## Differentiation
**Key differentiators:**
- Built specifically for **DepEd Order No. 015, s. 2026** (3-Term Trimester: Core 20/50/30 including `Makabansa`, Applied 20/60/20, GMRC/Values Education 20/50/30, `ST1 30% / ST2 30% / TE 40%`, both SY 2026–2027 `deped` and SY 2027–2028+ `zero_based` transmutation modes, plus custom formulas).
- **100% Local-First & Offline-First:** All records stay in IndexedDB (`GuroHelperDB`); works offline via PWA service worker with zero GuroHelper backend, zero accounts, and zero telemetry.
- **Offline OMR + Privacy-Masked BYOK AI (DO No. 3, s. 2026):** Printable A4 OMR sheets scanned offline with multi-shaded/cross-out detection and duplicate-paper blocking, plus optional BYOK Vision AI with a per-photo Privacy Header Mask and PII stripping.
- **Multi-Subject Student Sync + Alphabetical `1..N` Numbering:** Add a student once and sync across all subjects in a section, automatically numbered `1..N` for fast Vision AI / OMR matching.
- **Live-Formula DepEd `.xlsx` Export & `.json` Backup:** Exports `TERM 1`, `TERM 2`, `TERM 3`, `FINAL GRADES`, and `HELPER` sheets with real Excel formulas and iOS/Android native export support.
**How we do it differently:** Everything runs right inside the teacher's browser/device without requiring accounts or cloud storage, pairing DepEd-aligned math with instant phone scanning.
**Why that's better:** Teachers can grade anywhere—even in a zero-signal classroom—while staying compliant with RA 10173 and DepEd Order No. 3, s. 2026.

## Objections
| Objection | Response |
|---|---|
| "Baka bawal sa school o ma-leak ang grades at LRN ng mga bata?" (RA 10173 privacy worry) | 100% local-first sa device mo lang nakatago ang data (IndexedDB). Walang account, walang cloud server ng GuroHelper, at may Privacy Header Mask na nagtatakip ng pangalan kung gagamit ka ng optional BYOK AI. |
| "Paano kung walang Wi-Fi o load sa classroom?" | Gumagana kahit offline. Ang Class Record, OMR bubble scanner, Student Insights, at `.xlsx` export ay tumatakbo direkta sa phone mo nang walang internet. |
| "Sumusunod ba ito sa bagong 2026 MATATAG Trimester rules?" | Oo—naka-align sa DepEd Order No. 015, s. 2026 (3 Terms, Core/Applied/GMRC weights, ST1/ST2/TE sub-weights, at parehong SY 2026–2027 at SY 2027–2028+ transmutation). Independent productivity tool ito at hindi official DepEd app, kaya nasa teacher pa rin ang final review bago mag-submit. |
| "Paano kung mawala o masira ang phone ko?" | May one-tap full `.json` backup at restore sa Settings (excluded ang API keys for safety), plus instant `.xlsx` export na puwede mong i-save sa Files o Google Drive anytime. |

**Anti-persona:** Schools looking for a centralized division-wide cloud SIS/LMS with admin dashboards and multi-teacher real-time database sync.

## Switching Dynamics
**Push:** Late-night manual checking ("puyat"), broken formulas in mobile Excel, and re-typing student rosters across multiple subject files.
**Pull:** Snap-to-grade OMR/Vision scanning, automatic DO 015 transmutation, one-tap All Subjects for Section setup, and instant `.xlsx` export.
**Habit:** Familiar desktop Excel E-Class Record templates saved in folders.
**Anxiety:** Fear that formulas won't match division rules, or that data could vanish from browser storage—addressed via live Excel formula export, transparent DO 015 descriptors, and one-tap `.json` backups.

## Customer Language
**How they describe the problem:**
- "Puyat na naman sa pag-check at pag-encode ng E-Class Record."
- "Sobrang bagal ng Wi-Fi sa school, hindi mabuksan."
- "Nakakatakot mag-type sa maliit na Excel cell sa phone, nasisira yung formula."
**How they describe the solution:**
- "Isang scan lang, pasok na sa Class Record."
- "Gumagana kahit walang signal, tapos `.xlsx` na pag-export."
**Words to use:** Class Record, DO 015, Term 1–3, Trimester, SF9 remarks, OMR, offline, local-first, i-scan, i-export, walang puyat, sigurado sa data privacy (RA 10173).
**Words to avoid:** "DepEd Order No. 8" / "DO 8" (outdated), "Q1–Q4" (replaced by Term 1–3 Trimester), "Official DepEd App" (must include independent-tool disclaimer), "#1" / "Best" / "Free" badges inside Play Store graphics, AI buzzwords ("revolutionary", "seamless", "unlock").
**Glossary:**
| Term | Meaning |
|---|---|
| DO 015, s. 2026 | DepEd Order No. 015, s. 2026 — Revised K–12 (MATATAG) 3-Term Trimester grading & transmutation system |
| DO No. 3, s. 2026 | DepEd Order on responsible AI use requiring teacher verification of AI-assisted outputs |
| RA 10173 | Philippine Data Privacy Act of 2012 |
| ST1 / ST2 / TE | Summative Test 1 (30%), Summative Test 2 (30%), Terminal Examination (40%) |
| SF9 | School Form 9 (Learner's Progress Report Card) |
| BYOK | Bring Your Own Key — optional teacher-supplied Gemini, OpenAI, or Ollama API key |

## Brand Values
1. **Sa phone mo lang ang data.** Every student name, LRN, and score stays in local IndexedDB unless you explicitly export or send a masked crop.
*Costs us:* No server-side analytics, no user accounts, and no automatic cloud sync out of the box.
2. **Offline muna bago lahat.** Class Record, OMR scanning, insights, and `.xlsx` export must work with airplane mode on.
*Costs us:* Bundling ExcelJS and jsPDF client-side (larger initial PWA precache) instead of using a server API.
3. **Teacher pa rin ang may final say.** Automation drafts remarks and reads bubbles, while the teacher checks flagged items and approves every grade.
*Costs us:* Extra review queues, duplicate-paper blocks, and verification badges instead of blind auto-saving.

*Enforced in:* `src/db/database.ts` (local IndexedDB), `src/lib/ai/privacy.ts` (`assertPayloadContainsNoPii` & Privacy Header Mask), `src/pages/SmartScanPage.tsx` (duplicate paper guard & review queue), and `src/content/legal.ts` (RA 10173 & DO No. 3, s. 2026 notices).

## Brand Voice
| Attribute | Means | Doesn't mean | Example line |
|---|---|---|---|
| Warm Taglish | Natural Filipino-English teacher talk that feels like a helpful co-teacher | Deep poetic Tagalog or stiff corporate jargon | "Tapos na ang puyat sa E-Class Record." |
| Concrete & Practical | Naming exact forms, weights, and buttons (`TERM 1`, `.xlsx`, `SF9`) | Vague tech hype ("streamline your workflow") | "I-export ang 5-sheet `.xlsx` E-Class Record kahit offline." |
| Honest & Respectful | Clear about independent-tool status and teacher review | Claiming official DepEd endorsement or perfection | "Independent tool aligned with DO 015, s. 2026. I-review pa rin bago mag-submit." |

**Tone by context:**
- Launch / Front Page: Relatable, energetic Taglish focused on saving evenings and keeping data safe.
- Store Screenshots: Ultra-short English/Taglish punches (3–5 words per line) that read in 1 second at thumbnail size.
- Legal / Privacy: Clear, reassuring, plain-spoken compliance (RA 10173, DO 015, DO 3).

## Proof Points
**Metrics & Verifiable Product Facts:**
- **100% local-first IndexedDB storage** (`GuroHelperDB`) with full offline PWA support (`vite-plugin-pwa`).
- **5-sheet live-formula `.xlsx` export** (`TERM 1`, `TERM 2`, `TERM 3`, `FINAL GRADES`, `HELPER`) matching 2026 Revised K–12 Trimester structure.
- **3 official 2026 grading profiles** (Core 20/50/30, Applied 20/60/20, GMRC/Values Education 20/50/30) + custom formulas + `deped` & `zero_based` transmutation modes.
- **55/55 automated unit tests passing** across grading, OMR scanning, Excel export, insights, database, and AI privacy guards.
*(Note: No fabricated user counts, star ratings, or school logos. Keep claims strictly to verifiable product capabilities until black-box teacher pilot metrics are collected.)*

## Goals
**Business goal:** Drive adoption among Filipino Grades 1–10 teachers for the live PWA and prepare clean Google Play Store listing + paid social assets.
**Conversion action:** Launch / install the live PWA at `https://guro-helper.vercel.app`.

## Learnings
*Empty at launch — log A/B tests, ad CTRs, and teacher pilot feedback here.*

## Changelog
- v2 (2026-12-14) — Updated primary visual direction to Filament Zinc Dark Mode (`#09090b` canvas, `#18181b` cards, `#f59e0b` Gold accent, `#0f2b5b` Navy secondary, `#f4f4f5` text) across app captures, screenshot studio, and front page.
- v1 (2026-12-14) — Initial context compiled from codebase (`README.md`, `handoff.md`, `docs/HANDOFF.md`, `LAUNCH_PLAN.md`, `src/index.css`) and user `/grill-me` decisions (DO 015 s. 2026, DO 3 s. 2026, Crisp Academic Light palette, Warm Taglish voice, live PWA CTA).
