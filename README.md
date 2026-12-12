# GuroHelper — Teacher Class Record & Smart Scan

GuroHelper is a **100% local-first, offline-capable** Progressive Web App (PWA) for Filipino teachers, compatible with **DepEd Order No. 8, s. 2015** (Grades 1–10) and custom grading formulas. All student records, scores, scans, answer keys, lesson plans, and preferences stay in your browser's **IndexedDB** via Dexie.

> *Disclaimer: GuroHelper is an independent teacher productivity tool and is not officially affiliated with or endorsed by the Department of Education (DepEd).*

## Key Features
- **Class & Learner Management:** Create classes across DepEd subject presets or custom formulas, manage Male/Female learner lists, and bulk-import rosters.
- **DepEd Order No. 8 Class Record:** Automatic Written Work (WW), Performance Task (PT), Quarterly Assessment (QA) percentage score calculations, Initial Grade, and DepEd Transmutation Table (`60`–`100`) for Quarters 1–4.
- **DepEd `.xlsx` Export & `.json` Backup:** Export DepEd-compatible `.xlsx` E-Class Records (`Q1`–`Q4`, `Summary`, and `Transmutation` sheets with live Excel formulas) and export/restore full `.json` backups offline.
- **Answer Keys & Offline Smart Scan (OMR):** Build Master Answer Keys, download printable A4 OMR bubble sheet PDFs, and scan sheets offline with multi-shaded/cross-out detection plus **Manual Entry (No Photo)**.
- **MELCs & Lesson Plans:** Track MELCs competencies (Q1–Q4 presets or bulk import) and build DepEd-style DLL/DLP lesson plans with PDF export.
- **Student Insights (Offline):** Early warning alerts, item analysis, competency mastery, and bilingual (English/Filipino) SF9 report card remarks.
- **Optional BYOK AI (Opt-In):** Bring your own key (Google Gemini, OpenAI, or OpenAI-compatible/Ollama) for handwritten **Vision AI** scanning with a configurable Privacy Header Mask and anonymized SF9 narrative remark drafting. Learner names and LRNs are stripped before any external API request, and API keys are never included in `.json` backups.

## Local Development

```bash
npm install
npm run dev
```

### Scripts
- `npm run dev` — Start the Vite development server.
- `npm test` — Run all Vitest unit tests (`npx vitest run`).
- `npm run build` — Type-check (`tsc -b`) and build production assets + service worker into `dist/`.
- `npm run preview` — Preview the production build locally.

## Privacy & Offline Architecture
- **100% Local-First Storage:** Data lives in IndexedDB (`GuroHelperDB`) and works offline via the bundled PWA service worker (`vite-plugin-pwa`).
- **RA 10173 Safeguards:** No account, telemetry, or GuroHelper backend server. Optional BYOK AI sends only masked/anonymized inputs directly from your browser to your configured provider.

## Static Deployment
GuroHelper builds to a static SPA + PWA in `dist/` with ready-to-use configs included:
- **Cloudflare Pages / Netlify:** Deploy `npm run build` with publish directory `dist/`. `public/_headers` configures security headers and cache policies for `/sw.js`, `/manifest.webmanifest`, and `/assets/*`.
- **Vercel:** Deploy directly; `vercel.json` configures SPA fallback rewrites, security headers (`camera=(self)` for Smart Scan), and PWA cache-control headers.
