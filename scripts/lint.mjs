// `npm run lint`: runs oxlint on src/ and applies a ratchet for the rules the codebase does not fully pass yet.
// Ratcheted problems may not grow in any file beyond scripts/lint-baseline.json; every other error fails at once.
// `npm run lint -- --update-baseline` only ever lowers the baseline. `--verbose` lists every warning.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const BASELINE_FILE = 'scripts/lint-baseline.json';
const FILE_LINES_LIMIT = 500;
const FUNCTION_LINES_LIMIT = 150;

/** What to do about each problem: printed under it, so the message is a fix-it instruction. */
const FIX_HINTS = {
  'id-length':
    'Use a name that says what it is (CLAUDE.md "Naming"): px -> pillarX, k -> keyIndex. Only x y z i j dt a b _ ' +
    'may be shorter than 3 letters. Rename with ts-morph, not text replace.',
  'file-over-500-lines':
    'Split the file by job (CLAUDE.md "Size"): move each part into its own file, shared types/constants into a ' +
    'separate file to avoid cycles. A pure data table may opt out with ' +
    '`/* oxlint-disable max-lines -- pure data table */` at the top.',
  'function-over-150-lines':
    'Split the function into named steps called in the same order (CLAUDE.md "Size"), e.g. buildWalls(), ' +
    'buildRoof(), placeProps(). Keep the order of rng() calls identical.',
  'max-lines': 'Over ~300 lines: consider splitting the file by job before it reaches 500 (CLAUDE.md "Size").',
  'max-lines-per-function': 'Over ~80 lines: consider splitting it into named steps before it reaches 150.',
  'ban-ts-comment':
    'Do not silence the type checker. Fix the type; if it truly cannot be fixed, use ' +
    '`// @ts-expect-error -- <why>` with a real reason.',
  'no-explicit-any': 'Give it a real type: the actual interface, `unknown` plus a type guard, or a generic parameter.',
};

/** Rules whose existing problems are tolerated per file, as long as the count does not grow. */
const RATCHETED_RULES = new Set(['id-length', 'file-over-500-lines', 'function-over-150-lines']);

function runOxlint() {
  const result = spawnSync(process.execPath, ['node_modules/oxlint/bin/oxlint', '-f', 'json', 'src'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  try {
    return JSON.parse(result.stdout).diagnostics;
  } catch {
    console.error(result.stdout, result.stderr);
    console.error('oxlint did not produce JSON output: fix the error above (often a broken .oxlintrc.json).');
    process.exit(1);
  }
}

/** The rule name without its plugin, with the size rules split into "warn" and "too big" levels. */
function ruleOf(diagnostic) {
  const rule = diagnostic.code.replace(/^.*\((.*)\)$/, '$1');
  const lineCount = Number(diagnostic.message.match(/\((\d+)\)/)?.[1] ?? 0);
  if (rule === 'max-lines' && lineCount > FILE_LINES_LIMIT) return 'file-over-500-lines';
  if (rule === 'max-lines-per-function' && lineCount > FUNCTION_LINES_LIMIT) return 'function-over-150-lines';
  return rule;
}

function describe(diagnostic, rule) {
  const { line, column } = diagnostic.labels?.[0]?.span ?? {};
  const where = line ? `${diagnostic.filename}:${line}:${column}` : diagnostic.filename;
  const hint = FIX_HINTS[rule] ?? diagnostic.help;
  const limit = { 'file-over-500-lines': FILE_LINES_LIMIT, 'function-over-150-lines': FUNCTION_LINES_LIMIT }[rule];
  const message = limit
    ? diagnostic.message.replace(/Maximum allowed is \d+\./, `The hard limit is ${limit}.`)
    : diagnostic.message;
  return `${where}  ${rule}: ${message}${hint ? `\n    fix: ${hint}` : ''}`;
}

function countPerFile(diagnostics) {
  const counts = {};
  for (const { rule, diagnostic } of diagnostics) {
    counts[rule] ??= {};
    counts[rule][diagnostic.filename] = (counts[rule][diagnostic.filename] ?? 0) + 1;
  }
  return counts;
}

const diagnostics = runOxlint().map((diagnostic) => ({ diagnostic, rule: ruleOf(diagnostic) }));
const baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));
const ratcheted = diagnostics.filter(({ rule }) => RATCHETED_RULES.has(rule));
const currentCounts = countPerFile(ratcheted);
const failures = diagnostics.filter(
  ({ rule, diagnostic }) => diagnostic.severity === 'error' && !RATCHETED_RULES.has(rule),
);
const warnings = diagnostics.filter(
  ({ rule, diagnostic }) => diagnostic.severity !== 'error' && !RATCHETED_RULES.has(rule),
);

// A ratcheted file fails when it has more problems than its baseline: show all of that file's problems for the rule.
for (const [rule, files] of Object.entries(currentCounts)) {
  for (const [file, count] of Object.entries(files)) {
    const allowed = baseline[rule]?.[file] ?? 0;
    if (count > allowed) {
      console.error(`${file}: ${count} ${rule} problems, the baseline allows ${allowed}. Fix the new ones:`);
      failures.push(...ratcheted.filter((item) => item.rule === rule && item.diagnostic.filename === file));
    }
  }
}

if (process.argv.includes('--update-baseline')) {
  const lowered = {};
  for (const rule of RATCHETED_RULES) {
    lowered[rule] = {};
    for (const [file, allowed] of Object.entries(baseline[rule] ?? {})) {
      const count = Math.min(allowed, currentCounts[rule]?.[file] ?? 0);
      if (count > 0) lowered[rule][file] = count;
    }
  }
  writeFileSync(BASELINE_FILE, `${JSON.stringify(lowered, null, 2)}\n`);
  console.log(`Lowered ${BASELINE_FILE} to today's counts (it never goes up; raise it by hand only with a reason).`);
}

const warningCounts = {};
for (const { rule } of warnings) warningCounts[rule] = (warningCounts[rule] ?? 0) + 1;
if (process.argv.includes('--verbose')) for (const item of warnings) console.log(describe(item.diagnostic, item.rule));
const totals = [...RATCHETED_RULES].map((rule) => {
  const now = Object.values(currentCounts[rule] ?? {}).reduce((sum, count) => sum + count, 0);
  const allowed = Object.values(baseline[rule] ?? {}).reduce((sum, count) => sum + count, 0);
  return `${rule} ${now}/${allowed}`;
});
console.log(`lint: ratcheted (now/baseline): ${totals.join(', ')}`);
if (warnings.length > 0) {
  const summary = Object.entries(warningCounts).map(([rule, count]) => `${rule} ${count}`);
  console.log(`lint: warnings (not failing, --verbose to list): ${summary.join(', ')}`);
}

if (failures.length > 0) {
  for (const item of failures) console.error(describe(item.diagnostic, item.rule));
  console.error(`\nlint failed: ${failures.length} problem(s). Each one says how to fix it.`);
  process.exit(1);
}
