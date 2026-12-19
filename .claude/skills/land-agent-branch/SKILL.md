---
name: land-agent-branch
description: Merge a finished agent's worktree branch into main safely, verify it, then clean up its worktree, junction, branch, browser contexts and dev server. Use when an agent working in a git worktree has finished and its work should land on main.
argument-hint: '[branch-or-worktree-path]'
---

# Land an agent branch

Run from the main checkout, on `main`, with a clean working tree. Once, a failed merge was hidden by a pipe and the
branch got deleted anyway. So every step stops on failure, and the branch is deleted only after git proves it's merged.

Each code block is one Bash call (shell variables don't carry over), so set `BRANCH` and `WORKTREE` at the top of
each.

## 1. Merge

```bash
set -euo pipefail
BRANCH=<branch>                      # e.g. worktree-agent-abc123
WORKTREE=$(git worktree list --porcelain | awk -v b="refs/heads/$BRANCH" '/^worktree /{w=substr($0,10)} $0=="branch " b {print w}')
test -z "$(git status --porcelain --untracked-files=no)" || { echo 'main has uncommitted changes; stop'; exit 1; }
git log --oneline main.."$BRANCH"    # read what is landing
git merge --no-ff --no-edit "$BRANCH"
```

Don't pipe `git merge` into anything. If it fails, stop and resolve:

- Conflicts: open each file, keep both sides' intent, follow `CLAUDE.md`. Then `git add` and `git commit --no-edit`.
- If you can't resolve it cleanly, `git merge --abort` and report. Don't delete anything.

## 2. Verify

```bash
npx tsc --noEmit -p .
npx vite build
```

(Use `npm run check` instead once it exists.) Then a smoke test: start `npx vite --port <PORT> --strictPort` on a free
port from 5170-5199, open your own Playwright context at `/?win=land`, wait for `booted`, click `#start`, walk and
attack for a few seconds, check for console errors, close the context and stop the server. If anything fails, fix it
in a new commit or `git reset --hard ORIG_HEAD` (only before pushing) and report.

## 3. Clean up

```bash
set -euo pipefail
BRANCH=<branch>; WORKTREE=<path from step 1>
MSYS2_ARG_CONV_EXCL='*' cmd /c rmdir "$(cygpath -w "$WORKTREE")\\node_modules" 2>/dev/null || true   # junction only
git worktree remove "$WORKTREE"      # add --force only for leftover build output, never rm -rf
git merge-base --is-ancestor "$BRANCH" main || { echo "$BRANCH is not in main; keeping it"; exit 1; }
git branch -d "$BRANCH"
```

Never `rm -rf` a worktree: its `node_modules` junction points at main's packages. If `git worktree remove` says the
worktree is locked, run `git worktree unlock "$WORKTREE"` first.

Then:

- Close the agent's browser contexts and windows.
- Check that nothing still listens on 5170-5199: `netstat -ano | grep -E ':51[7-9][0-9] .*LISTENING'`. Stop leftover
  servers that belonged to the agent.
- Delete the agent's screenshots and scratch files.
- Check free RAM (command in `CLAUDE.local.md`).
- Add a `CHANGELOG.md` entry if the batch is finished. Don't push unless asked; build passes before any push.

Report in two or three lines: what landed, check results, what was cleaned up.
