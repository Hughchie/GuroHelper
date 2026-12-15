# GuroHelper — Teacher Class Record & Smart Scan

GuroHelper is a **100% local-first, offline-capable** Progressive Web App (PWA) for Filipino teachers (React 19, TypeScript, Vite, Tailwind CSS v4, Dexie/IndexedDB), aligned with **DepEd Order No. 015, s. 2026** (Revised K–12 / MATATAG Trimester E-Class Record, Grades 1–10), **DepEd Order No. 3, s. 2026** (AI Use), and custom grading formulas. All student records, scores, scans, answer keys, and preferences stay in your browser's **IndexedDB** via Dexie.

> *Disclaimer: GuroHelper is an independent teacher productivity tool and is not officially affiliated with or endorsed by the Department of Education (DepEd).*

## Key Features
- **Class & Learner Management:** Guided Grade-Level onboarding, grade-aware Revised K–12 subject presets (Single Subject or **All Subjects for Section**), alphabetical student numbering (`1..N`), bulk roster import, and **Multi-Subject Student Sync** (deduplicated by LRN or normalized name).
- **DepEd Order No. 015, s. 2026 Trimester Class Record:** 3-Term (`Term 1`–`Term 3`) grading with official 2026 profiles (**Core 20/50/30**, **Applied 20/60/20**, **GMRC/Values Education 20/50/30**, including `Makabansa`), sub-weighted Examinations (`ST1 30% / ST2 30% / TE 40%`), both **SY 2026–2027 Adjusted Table (`deped`)** and **SY 2027–2028+ (`zero_based`)** transmutation modes, DO 015 descriptors (`Advancing`, `Benchmarking`, `Connecting`, `Developing`, `Emerging`), and custom grading formulas.
- **DepEd `.xlsx` Export & `.json` Backup:** Export offline 2026 Trimester `.xlsx` E-Class Records (`TERM 1`, `TERM 2`, `TERM 3`, `FINAL GRADES`, and `HELPER` sheets with live Excel formulas), export/restore full `.json` backups offline, and use native iOS/iPadOS Web Share Sheet export support.
- **Answer Keys & Offline Smart Scan (OMR):** Build Master Answer Keys, download printable A4 OMR bubble sheet PDFs, and scan sheets offline with tilt-resilient multi-shaded/cross-out detection, duplicate paper guard, camera-off-by-default privacy, and **Manual Entry (No Photo)**.
- **Student Insights (Offline):** Early warning alerts, item analysis, DO 015 descriptor bands (`90–100 / 80–89 / 75–79 / 65–74 / < 65`), and bilingual (English/Filipino) SF9 report card remarks. *(Curriculum/MELCs & DLL/DLP lesson plans are currently hidden in the UI for the teacher demo; see [docs/UNUSED_FEATURES.md](docs/UNUSED_FEATURES.md).)*
- **Optional BYOK AI (Opt-In, DO No. 3, s. 2026):** Bring your own key (Google Gemini, OpenAI, or OpenAI-compatible/Ollama) for handwritten **Vision AI** scanning with a per-photo Privacy Header Mask & numeric Student Number auto-matching, plus anonymized SF9 narrative remark drafting with teacher-verification safeguards. Learner names and LRNs are stripped before any external API request, and API keys are excluded from `.json` backups.

## Local Development

```bash
npm install
npm run dev
```

### Scripts
- `npm run dev` — Start the Vite development server.
- `npm test` — Run all Vitest unit tests (`npx vitest run`).
- `npm run test:watch` — Run Vitest in watch mode.
- `npm run build` — Type-check (`tsc -b`) and build production assets + service worker into `dist/`.
- `npm run preview` — Preview the production build locally.

## Privacy & Offline Architecture
- **100% Local-First Storage:** Data lives in IndexedDB (`GuroHelperDB`) and works offline via the bundled PWA service worker (`vite-plugin-pwa`).
- **RA 10173 & DO No. 3, s. 2026 Safeguards:** No account, telemetry, or GuroHelper backend server. Optional BYOK AI requires explicit consent and sends only masked/anonymized inputs directly from your browser to your configured provider.

## Static Deployment
GuroHelper builds to a static SPA + PWA in `dist/` with ready-to-use configs included:
- **Vercel:** Deploy directly; `vercel.json` configures SPA fallback rewrites, security headers (`camera=(self)` for Smart Scan), and PWA cache-control headers.
- **Cloudflare Pages / Netlify:** Deploy `npm run build` with publish directory `dist/`. `public/_headers` configures security headers and cache policies for `/sw.js`, `/manifest.webmanifest`, and `/assets/*`.
