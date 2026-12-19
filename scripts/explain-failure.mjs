// Printed after a check step fails (`tool || node scripts/explain-failure.mjs <step>`): what to do about it.
// The tool's own output above says where; this says how to fix it. Always exits 1 so the failure stands.

const HOW_TO_FIX = {
  format: 'Run `npm run format` (Prettier rewrites the files), then commit the result.',
  typecheck:
    'Fix the type errors above. Do not silence them with `any`, `@ts-ignore` or `@ts-nocheck`; if a line ' +
    'truly cannot be typed, use `// @ts-expect-error -- <why>`.',
  layers:
    'Each problem above says which layer rule it breaks and how to fix it (CLAUDE.md "Layers"). Do not add it to ' +
    '.dependency-cruiser-known-violations.json: that list only shrinks. If you removed a violation, refresh it with ' +
    '`npx depcruise src --output-type baseline --output-to .dependency-cruiser-known-violations.json` and check ' +
    'the diff only deletes lines.',
  unused:
    'Delete what knip lists (CLAUDE.md "Repetition and unused code"): unused files, exports (drop the `export` if ' +
    'it is used in its own file) and packages (`npm uninstall`). If it is an unconnected feature the owner wants ' +
    "to keep, do not delete it: report it, and only with the owner's OK tag it with a `/** @public <why> */` comment.",
  dupes:
    'The clone listed above is new copy-paste. Merge the copies into one shared helper in the lowest common layer ' +
    '(CLAUDE.md "Repetition": same reason to change, same details, three or more copies), or rewrite one so they ' +
    'differ. Do not add it to .jscpd-baseline.json.',
};

const step = process.argv[2];
console.error(`\n${step} failed. How to fix: ${HOW_TO_FIX[step] ?? 'see the messages above.'}`);
process.exit(1);
