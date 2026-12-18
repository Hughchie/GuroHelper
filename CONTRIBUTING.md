# Contributing to GuroHelper

Welcome! GuroHelper is an offline-first PWA for Filipino teachers. To keep the live app stable while welcoming UI/UX and frontend contributions, please follow these rules.

> **New to GitHub or working in a team?** Read [GITHUB_GROUP_GUIDE.md](./GITHUB_GROUP_GUIDE.md) first—it walks through branching, Pull Requests, and conflict resolution step by step (using either VS Code / GitHub Desktop or the CLI).

---

## 1. Local Setup

```bash
# Install dependencies
npm install

# Start the development server
npm run dev

# Run unit tests
npm test

# Type-check and build for production
npm run build
```

If you are working inside `frontpage/`:
```bash
cd frontpage
npm install
npm run dev
npm run build
```

---

## 2. Branch & Pull Request Rules

- **Never push directly to `main`.** `main` deploys directly to production.
- **Create a dedicated branch per task** using clear prefixes:
  - `ui/` — visual styling, layout, responsive fixes
  - `feat/` — new UI screens or components
  - `fix/` — bug fixes
  - `docs/` — documentation updates
- **Keep PRs small and focused:** aim for **one component, screen, or fix per PR**.
- **All checks must pass:** GitHub Actions runs **App Build & Test** (`npm test` + `npm run build`) and **Frontpage Build** on every PR.
- **Owner approval required:** Every PR requires review and approval from `@Hughchie`.

---

## 3. Code Boundaries (UI vs. Core Logic)

To protect grading accuracy and offline data integrity:

- **Safe collaborator zones:**
  - Presentational components in `src/components/`
  - Marketing / landing page in `frontpage/`
  - Layout, Tailwind styling, and UI polish tasks explicitly assigned to you
- **Protected core zones (do not modify unless explicitly agreed):**
  - `src/lib/` (DepEd Order No. 015 grading engine, OMR scanner, AI privacy masking, Excel/ZIP exporters)
  - `src/db/` (Dexie IndexedDB schema and migrations)
  - `src/types/` (shared TypeScript domain models)
  - `package.json`, `package-lock.json`, `vite.config.ts`, `vercel.json`, `.github/`

When building a new UI component, keep it **pure and prop-driven** using the TypeScript types agreed upon in the issue/task. Do not install new npm packages without asking first.

---

## 4. Required Screenshots & Self-Review

- **UI PRs must include screenshots** (both **Mobile** and **Desktop** views) in the Pull Request description.
- **AI-assisted code:** Using AI assistants is fine, but **you are responsible for every line in your PR**. Before opening a PR:
  - Remove unused imports, placeholder comments, and dead files.
  - Verify TypeScript compiles cleanly (`npm run build`).
  - Confirm the UI matches GuroHelper's existing Tailwind styling and DepEd Order No. 015 (`Term 1–3`) terminology.

---

## 5. Zero-Secret Policy

- Never commit `.env`, `.env.*`, API keys, tokens, or personal data.
- GuroHelper runs 100% locally in the browser; any Vision AI keys are BYOK (entered by the user in Settings) and must never be hardcoded.
