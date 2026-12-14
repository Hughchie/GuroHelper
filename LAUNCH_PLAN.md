# GuroHelper — Hard Launch Implementation Plan

> **Status:** Planned (do not implement until after initial teacher black-box testing).

---

## 1. Initial Teacher Black-Box Testing

- **Recommended Duration:** **1–2 weeks** (7–14 days) with **5–10 teachers** across different grade levels/subjects.
- **Why 1–2 weeks:** Long enough for teachers to run at least one real quiz/seatwork cycle (create class → import students → scan papers → export DepEd Excel), without dragging out feedback.
- **What to collect:**
  - Any confusion in onboarding, class/subject setup, or student sync.
  - Vision AI / OMR scan accuracy on real phone photos (lighting, angles, handwriting, duplicate paper guard).
  - DepEd Excel export compatibility with their actual school/division templates.
  - Offline / PWA refresh behavior.

---

## 2. Archive & Remove Unused Features

Instead of deleting the hidden features permanently, move them out of `src/` into a dedicated archive folder so they can be restored later if needed:

- **Target Archive Folder:** `archive/unused-features/` (outside `src/` so Vite/TypeScript builds ignore it).
- **Steps (when ready):**
  1. Review `docs/UNUSED_FEATURES.md` for the complete list of hidden features (Curriculum & Lessons, MELC / Competency Mastery, etc.).
  2. Move unused feature components, pages, and helpers into `archive/unused-features/` (preserving their relative paths or adding a short `README.md` inside `archive/unused-features/`).
  3. Remove dead routes, sidebar entries, and unused imports from `src/`.
  4. Run `npm test` and `npm run build` to verify nothing active depends on them.

---

## 3. Most Applicable Free / Low-Cost API Method

For Vision AI / Gemini calls in a public launch without exposing API keys in the browser:

- **Recommended Setup:** **Vercel Serverless Function (`/api/...`) + Gemini API Free Tier (Google AI Studio)**
  - **Why:**
    - Keeps the Gemini API key server-side (never exposed in client JS).
    - **Free tier** on Google AI Studio is sufficient for early teacher testing and small-scale launch.
    - Built-in **rate limiting** (e.g., per-IP or per-session daily scan cap) prevents abuse and unexpected quota exhaustion.
  - **Optional Fallback:** **BYOK (Bring Your Own Key)** in Settings for power users or schools that want unlimited scans using their own Google AI Studio key.
- **Implementation Notes:**
  - Add a `/api/vision` (or `/api/gemini`) Vercel serverless route.
  - Store `GEMINI_API_KEY` in Vercel Environment Variables.
  - Add basic request validation (payload size limit, allowed MIME types, rate limit).

---

## 4. Legal & Compliance Double-Check (Zero Shenanigans)

Before a public/hard launch, verify every item below:

### A. Philippine Data Privacy Act of 2012 (RA 10173)
- **Minimization & Local-First:** Keep student records, grades, and LRNs stored locally in the browser (IndexedDB) by default—do not store student PII on external servers unless explicitly required and consented.
- **Vision AI Privacy Mask:** Keep the privacy header mask enabled by default so student names/LRNs are masked before images are sent to any external AI API.
- **Data Processing Disclosure:** Clearly state in the Privacy Policy what data (if any) leaves the device (e.g., cropped/masked answer sheets sent to Gemini API) and that it is not used to train public models (verify Google AI Studio / Gemini API data-retention terms).
- **User Rights:** Provide clear export (backup) and delete/wipe-all-data controls in Settings.

### B. DepEd Compliance
- **DepEd Order No. 015, s. 2026:** Verify grading weights, transmutation tables (`deped` vs `zero_based`), and Excel export formulas match official division/school expectations.
- **DepEd Order No. 3, s. 2026 (AI Use):** Maintain the explicit **AI Validation Notice** reminding teachers that AI-assisted scanning/scoring must be reviewed and verified by the teacher before finalizing grades.

### C. Terms of Service, Privacy Policy & Disclaimers
- Publish clear, accessible **Terms of Service** and **Privacy Policy** pages/modals.
- Include a clear **"As-Is" / Teacher Verification Disclaimer**: GuroHelper is a teacher productivity tool; final grade accuracy and official DepEd submission remain the teacher's responsibility.
- Ensure no unauthorized use of official DepEd logos or implied DepEd endorsement.

---

## 5. Hosting Strategy (Vercel vs. Alternatives)

- **Current Choice (Testing & Soft Launch): Vercel**
  - Already configured with auto-deploy from `main`.
  - Handles both the Vite PWA and a lightweight `/api/...` Gemini proxy with zero server maintenance.
- **Caveats for Hard / Commercial Launch:**
  1. **Commercial Use:** Vercel's free Hobby tier is strictly for **non-commercial/personal** projects. Monetizing (paid plans, school licenses) requires **Vercel Pro (\$20/mo)** or migrating hosts.
  2. **Function Timeouts:** Vercel Hobby serverless functions have a **10-second timeout**, which large/slow Vision AI image uploads could occasionally hit.
- **Recommended Alternative (If Monetizing or Hitting Limits): Cloudflare Pages + Cloudflare Workers**
  - Free tier allows **commercial use**.
  - Includes **100,000 Worker requests/day** free, fast edge network, and virtually no cold starts for the Gemini API proxy.

---

## 6. Maybe / Future Considerations

- **Optional User Accounts (OAuth / Google Sign-In):**
  - **Current Decision:** Keep the app **account-free (local-first)** for testing and initial launch to minimize friction, preserve offline support, and keep **RA 10173 (Data Privacy Act)** server-side data exposure minimal.
  - **Revisit Later If:** Teachers request **multi-device sync** (e.g., scan on phone, export on laptop) or if you introduce **paid plans / school licenses** and per-user API quota tracking.
