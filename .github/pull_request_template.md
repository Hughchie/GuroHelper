## Summary
<!-- Briefly describe what this PR changes and why. -->

## Scope / Areas Touched
<!-- Check all that apply -->
- [ ] UI component / styling (`src/components/`, `src/pages/`, `frontpage/`)
- [ ] Documentation (`*.md`)
- [ ] Core domain / DB / config (`src/db/`, `src/lib/`, `package.json`, `vercel.json`) — *requires explicit prior approval*

## Screenshots (Required for UI Changes)
<!-- Drag and drop screenshots or short screen recordings here -->
| Desktop | Mobile |
| --- | --- |
| <!-- Paste desktop screenshot --> | <!-- Paste mobile screenshot --> |

## Pre-Merge Verification Checklist
- [ ] `npm test` passes locally with zero failures
- [ ] `npm run build` (`tsc -b && vite build`) succeeds locally (and `npm run build` in `frontpage/` if `frontpage/` was edited)
- [ ] Tested on both **mobile** and **desktop** viewports
- [ ] No unapproved edits to `src/db/`, `src/lib/`, `package.json`, or `vercel.json`
- [ ] No secrets, `.env` files, or API keys included
- [ ] If AI tools were used, I reviewed every generated line, removed unused code/files, and confirmed it matches existing project types and patterns
