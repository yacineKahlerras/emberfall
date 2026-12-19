// PreToolUse hook (Bash|PowerShell): blocks the commands that have hurt this repo before.
// Exit code 2 blocks the command; the message on stderr tells the agent what to do instead.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const ATTRIBUTION = /co-authored-by:\s*claude|generated with \[?claude|noreply@anthropic\.com/i;

function findProblem(command, cwd) {
  for (const step of command.split(/&&|\|\||[;|\n]/)) {
    const words = step.trim();
    const isRecursiveDelete =
      /^(sudo\s+)?rm\s+(.*\s)?(-[a-z]*r|--recursive)/i.test(words) ||
      /^(remove-item|ri|del|rm)\b.*\s-r(ecurse)?\b/i.test(words) ||
      /^(cmd(\.exe)?\s+\/c\s+)?(rmdir|rd)\s+.*\/s\b/i.test(words);
    if (isRecursiveDelete && /worktree/i.test(words)) {
      return (
        'Blocked: never delete a worktree recursively. Its node_modules is a junction to the main checkout, so this ' +
        'can wipe main\'s packages. Unlink the junction first (MSYS2_ARG_CONV_EXCL=\'*\' cmd /c rmdir <worktree>\\node_modules), ' +
        'then run: git worktree remove <worktree>'
      );
    }
    const isPackageInstall = /^(npm|pnpm|yarn)\s+(install|i|ci|add)\b/i.test(words);
    if (isPackageInstall && /[\\/]\.claude[\\/]worktrees[\\/]/i.test(cwd.replace(/\\/g, '/') + '/')) {
      return (
        'Blocked: installing packages inside a worktree replaces its node_modules junction with a 300 MB copy. ' +
        'Ask the coordinator to install the package on main; it then appears here through the junction.'
      );
    }
    if (/^git\b.*\spush\b/.test(words) && /\s(--force|-f|--force-with-lease)(=|\s|$)/.test(words + ' ')) {
      if (/[\s:+]main\b/.test(words) || (!namesRefspec(words) && currentBranch(cwd) === 'main')) {
        return (
          'Blocked: force-pushing main rewrites the public history. Push normally. If a history rewrite is really ' +
          'intended, stop and ask the owner; they run it themselves.'
        );
      }
    }
  }
  if (/\bgit(\s+-[Cc]\s+\S+)*\s+commit\b/.test(command) && ATTRIBUTION.test(command)) {
    return 'Blocked: commit messages must carry no AI attribution (no Co-Authored-By: Claude, no "Generated with Claude", no noreply@anthropic.com). Remove those lines and commit again.';
  }
  return null;
}

// True when the push names what to push (`git push origin feature`), not just a remote.
function namesRefspec(pushCommand) {
  const afterPush = pushCommand.split(/\spush\b/)[1] ?? '';
  return afterPush.split(/\s+/).filter((word) => word && !word.startsWith('-')).length >= 2;
}

function currentBranch(cwd) {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

const payload = JSON.parse(readFileSync(0, 'utf8'));
const problem = findProblem(String(payload.tool_input?.command ?? ''), payload.cwd || process.cwd());
if (problem) {
  process.stderr.write(problem + '\n');
  process.exit(2);
}
