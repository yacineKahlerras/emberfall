// Stop / SubagentStop hook: before an agent says "done", run the fast checks (type check, lint) on its work.
// If they fail, the agent is sent back to fix them. Skips when no TypeScript changed or the same state already passed.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

const CHECKED_PATHS = /^(src|tests|e2e|scripts)\/.*\.(ts|mts|mjs)$|^[^/]+\.config\.(ts|mjs|js)$/;

function run(command, cwd) {
  return execSync(command, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function changedFiles(cwd) {
  const uncommitted = run('git status --porcelain', cwd)
    .split('\n')
    .map((line) => line.slice(3).trim());
  let onBranch = [];
  try {
    const base = run('git merge-base HEAD main', cwd).trim();
    onBranch = run(`git diff --name-only ${base} HEAD`, cwd).split('\n');
  } catch {
    // no main branch to compare with: only uncommitted changes count
  }
  return [...uncommitted, ...onBranch].filter((file) => CHECKED_PATHS.test(file));
}

function stateFingerprint(cwd) {
  return (
    run('git rev-parse HEAD', cwd).trim() +
    ':' +
    run('git diff HEAD', cwd).length +
    ':' +
    run('git status --porcelain', cwd)
  );
}

function fastChecks(cwd) {
  const scripts = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')).scripts ?? {};
  const commands = ['npx tsc --noEmit -p .'];
  if (scripts.lint) commands.push('npm run --silent lint');
  for (const command of commands) {
    try {
      run(command, cwd);
    } catch (error) {
      const output = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim().split('\n').slice(0, 40).join('\n');
      return { failedCommand: command, output };
    }
  }
  return null;
}

function main() {
  const payload = JSON.parse(readFileSync(0, 'utf8'));
  const cwd = payload.cwd || process.env.CLAUDE_PROJECT_DIR || '.';
  if (!existsSync(join(cwd, 'package.json')) || !existsSync(join(cwd, 'node_modules'))) return;
  if (changedFiles(cwd).length === 0) return;

  const passMarker = join(run('git rev-parse --absolute-git-dir', cwd).trim(), 'claude-checks-passed');
  const fingerprint = stateFingerprint(cwd);
  if (existsSync(passMarker) && readFileSync(passMarker, 'utf8') === fingerprint) return;

  const failure = fastChecks(cwd);
  if (!failure) {
    writeFileSync(passMarker, fingerprint);
    return;
  }
  const reason =
    `Fast checks failed (${failure.failedCommand}). Fix the root cause before finishing; ` +
    `do not silence the check with @ts-ignore, disable comments or "any".\n${failure.output}`;
  if (payload.stop_hook_active) {
    // Already sent back once: let it stop, but make the failure visible instead of looping forever.
    console.log(JSON.stringify({ systemMessage: `Warning: finished with failing checks. ${reason}` }));
    return;
  }
  console.log(JSON.stringify({ decision: 'block', reason }));
}

main();
