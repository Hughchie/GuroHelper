# How to Use GitHub as a Group (Team & Hackathon Workflow Guide)

Whether you are contributing to **GuroHelper**, building a **campus hackathon app**, or working on a **school group project**, GitHub works best when everyone follows the same simple workflow. This guide explains the rules and gives you both **GUI (VS Code / GitHub Desktop)** and **CLI (`git`)** steps.

---

## 1. The 5 Golden Rules of Group GitHub

1. **Never push directly to `main`.**
   `main` is the "always working" version of the project (often connected directly to live deployment like Vercel). Treat `main` as read-only for direct edits.
2. **One branch = one task.**
   Never edit two unrelated features on the same branch, and never share a single personal branch like `lawrence-dev` across multiple weeks. Create a fresh branch for each task, merge it, then delete it.
3. **Always `pull` `main` before starting a new branch.**
   Branching off an outdated `main` is the #1 cause of painful merge conflicts.
4. **Keep Pull Requests (PRs) small.**
   A PR of 1 component or 1 screen takes 5 minutes to review. A PR touching 25 files takes hours and breaks other teammates' work.
5. **Never commit secrets or build artifacts.**
   Never commit `.env`, API keys, `node_modules/`, or `dist/`. Always verify `.gitignore` is working before committing.

---

## 2. Team Roles & Permissions

Understanding who has what access prevents accidental disasters:

| Role | What They Can Do | When to Use |
| --- | --- | --- |
| **Owner / Admin** | Manages repo settings, branch protection rules, deployments, and merges critical PRs. | Project lead / repo creator. |
| **Write Collaborator** | Creates branches inside the repo and opens PRs. Cannot push directly to protected `main` or change repo settings. | Trusted teammates on a hackathon or ongoing group project. |
| **Fork Contributor** | Forks the repo to their own GitHub account, pushes to their fork, and opens a PR into the upstream repo. | Open-source contributors or trial collaborators (safest option for public repos). |

> **Why is `main` protected?** Branch protection ensures nobody—even by accident—can overwrite `main`, force-push over teammate commits, or merge code that fails tests or TypeScript builds.

---

## 3. Branching & Naming Conventions

Always name branches with a short prefix + kebab-case description:

- `feat/<short-name>` — new feature or screen (e.g., `feat/score-entry-modal`)
- `ui/<short-name>` — layout, styling, or responsive polish (e.g., `ui/mobile-nav-spacing`)
- `fix/<short-name>` — bug fix (e.g., `fix/button-overlap-on-ios`)
- `docs/<short-name>` — documentation updates (e.g., `docs/readme-setup`)

**Commit message tips:** Keep messages short and clear in imperative tense:
- Good: `ui: polish mobile padding on score entry card`
- Bad: `update`, `asdf`, `final final fix`

---

## 4. Step-by-Step Group Workflow

### Step 0: One-Time Setup

#### Using GitHub Desktop / VS Code
1. Install **Git** and **VS Code** (or **GitHub Desktop**).
2. In GitHub Desktop: **File → Clone repository** → select the repo URL → choose a local folder.
3. Open the folder in VS Code, open the Terminal (`Ctrl + ~`), and run:
   ```bash
   npm install
   npm run dev
   ```

#### Using CLI
```bash
git clone https://github.com/Hughchie/GuroHelper.git
cd GuroHelper
npm install
npm run dev
```

*(If contributing via a **Fork**, clone **your fork** instead, and add the original repo as `upstream`: `git remote add upstream https://github.com/Hughchie/GuroHelper.git`.)*

---

### Step 1: Sync `main` & Create Your Task Branch

Before writing a single line of code, make sure your local `main` matches GitHub, then branch off it.

#### Using VS Code / GitHub Desktop
1. Switch to the `main` branch (bottom-left branch indicator in VS Code, or **Current Branch** in GitHub Desktop).
2. Click **Pull** (or **Fetch origin → Pull origin**).
3. Create a new branch from `main` (e.g., `ui/quiz-card-layout`).

#### Using CLI
```bash
git checkout main
git pull origin main
git checkout -b ui/quiz-card-layout
```

---

### Step 2: Build, Test, and Make Small Commits

Work on your assigned component/files, verify everything compiles and passes tests, then commit only what belongs to your task.

#### Check your work locally first
```bash
npm test
npm run build
```

#### Using VS Code / GitHub Desktop
1. Open the **Source Control** tab in VS Code (or **Changes** in GitHub Desktop).
2. **Click each changed file to inspect the diff**—make sure you didn't accidentally edit shared config files or leave debug `console.log`s behind.
3. Stage the files you intend to commit (`+` in VS Code, checkboxes in GitHub Desktop).
4. Enter a clear commit message and click **Commit**, then **Publish branch / Push**.

#### Using CLI
```bash
git status
git diff
git add src/components/YourComponent.tsx
git commit -m "ui: build responsive quiz card layout"
git push -u origin ui/quiz-card-layout
```

---

### Step 3: Sync With Latest `main` Before Opening a PR

While you were working, teammates may have merged PRs into `main`. Pull `main` into your branch so you catch any conflicts *before* asking for a review:

#### Using VS Code / GitHub Desktop
1. Switch to `main` → **Pull**, then switch back to your branch (`ui/quiz-card-layout`).
2. In GitHub Desktop: **Branch → Merge into current branch → select `main`**.
3. In VS Code Command Palette (`Ctrl+Shift+P`): **Git: Merge Branch...** → select `main`.
4. Run `npm test && npm run build` again, then **Push**.

#### Using CLI
```bash
git checkout main
git pull origin main
git checkout ui/quiz-card-layout
git merge main
npm test
npm run build
git push
```

---

### Step 4: Open a Pull Request & Respond to Review

1. Go to the repository on GitHub—you'll see a yellow banner **"Compare & pull request"** for your branch. Click it.
2. Fill out the PR template:
   - Summarize what changed and why.
   - Attach **Desktop + Mobile screenshots** for any UI work.
   - Complete the verification checklist.
3. Wait for automated CI checks (**App Build & Test** / **Frontpage Build**) to turn green.
4. **If the reviewer requests changes:**
   - Do **not** close the PR or create a new branch!
   - Stay on the **same branch** (`ui/quiz-card-layout`), make the fixes locally, commit, and `git push`.
   - The open PR updates automatically. Reply to each review comment and mark conversations resolved once fixed.

---

### Step 5: Post-Merge Cleanup

Once your PR is merged into `main`, delete the old branch and return to `main` before starting your next task.

#### Using VS Code / GitHub Desktop
1. Switch back to `main`.
2. Click **Pull** to bring the merged changes down.
3. Delete your old local branch (GitHub can auto-delete the remote branch on merge).

#### Using CLI
```bash
git checkout main
git pull origin main
git branch -d ui/quiz-card-layout
```

---

## 5. Handling Merge Conflicts Calmly

A merge conflict simply means **two people edited the exact same lines in the same file** (or one deleted a file another edited). It is completely normal—don't panic and never force-push!

### How to resolve a conflict in VS Code
1. VS Code highlights conflicting files with `C` and marks the code with:
   ```text
   <<<<<<< HEAD (Current Change - your branch)
   ...your code...
   =======
   ...teammate's code from main...
   >>>>>>> main (Incoming Change)
   ```
2. Use VS Code's inline buttons (**Accept Current**, **Accept Incoming**, **Accept Both**) or open the **Merge Editor** to combine both changes cleanly.
3. Make sure none of the `<<<<<<<`, `=======`, or `>>>>>>>` markers remain in the file.
4. Run `npm test` and `npm run build` to prove the merged code works.
5. Stage the resolved file, commit the merge (`git commit`), and `git push`.

### Emergency Bailout (If You Mess Up Mid-Merge)
If a merge goes sideways before you commit it, cancel safely and return to how things were before:
```bash
git merge --abort
```
*(Your uncommitted merge attempt disappears cleanly with zero damage.)*

---

## 6. Group & Hackathon Best Practices

- **Divide ownership by file/feature:** Before coding, agree in chat or GitHub Issues who owns which screen/component so two people aren't editing the same file simultaneously.
- **Use GitHub Issues as your task board:** Assign 1 person per Issue, and reference it in your PR (`Closes #12`).
- **Don't blindly commit AI-generated code:** If you use AI tools to build UI, review the diff before committing. AI often rewrites unrelated files, adds unnecessary packages, or invents wrong field names.
- **Never share `.env` or deployment logins:** Pass `.env.example` in Git and send real keys via a secure channel (or keep them local).
- **Daily sync (especially in hackathons):** Merge small PRs every few hours rather than holding massive branches until 1 hour before submission.

---

## 7. Quick-Reference Git Cheat Sheet

| Goal | Command |
| --- | --- |
| Check current branch & modified files | `git status` |
| See exact line changes before committing | `git diff` |
| Switch to `main` and get latest code | `git checkout main && git pull origin main` |
| Create and switch to a new branch | `git checkout -b feat/my-task` |
| Stage specific file(s) | `git add path/to/file.tsx` |
| Commit staged changes | `git commit -m "feat: short description"` |
| Push branch to GitHub (first time) | `git push -u origin feat/my-task` |
| Push updates to an existing PR branch | `git push` |
| Undo local edits to an uncommitted file | `git checkout -- path/to/file.tsx` |
| Cancel an in-progress merge conflict | `git merge --abort` |
| Delete a merged local branch | `git branch -d feat/my-task` |
