// The layer rules from CLAUDE.md ("Layers") and the ban on import cycles, checked by `npm run layers`.
// Existing violations are listed in .dependency-cruiser-known-violations.json (a ratchet): only new ones fail.
// Each rule's `comment` is printed on failure, so it says how to fix the import, not just what is wrong.

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-import-cycle',
      severity: 'error',
      comment:
        'This import closes a cycle. Break it: move the shared types/constants into their own small file that both ' +
        'sides import, or pass the value in as a parameter (or register a callback) instead of importing it back.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'core-imports-nothing-above',
      severity: 'error',
      comment:
        'core/ may not import world/, actors/, game/ or app/. Move the needed code down into core/, or have the ' +
        'higher layer pass the value in (a parameter, a setter, or a registered callback).',
      from: { path: '^src/core/' },
      to: { path: '^src/(world|actors|game|app)/' },
    },
    {
      name: 'world-imports-only-core',
      severity: 'error',
      comment:
        'world/ may only import core/ and world/. Move the shared type or helper into core/, or let game/ (or app/) ' +
        'connect the two sides by passing the value in.',
      from: { path: '^src/world/' },
      to: { path: '^src/(actors|game|app)/' },
    },
    {
      name: 'actors-import-only-core',
      severity: 'error',
      comment:
        'actors/ may only import core/ and actors/. Move the shared type or helper into core/, or let game/ (or ' +
        'app/) connect the two sides by passing the value in.',
      from: { path: '^src/actors/' },
      to: { path: '^src/(world|game|app)/' },
    },
    {
      name: 'game-does-not-import-app',
      severity: 'error',
      comment:
        'game/ may not import app/ (app/ is the per-frame loop on top). Move the code into game/, or have app/ pass ' +
        'it in or call game/ instead.',
      from: { path: '^src/game/' },
      to: { path: '^src/app/' },
    },
    {
      name: 'nothing-imports-main',
      severity: 'error',
      comment:
        'Nothing may import src/main.ts (it is only the list of boot steps). Move the code you need into the right ' +
        'layer (core/, world/, actors/, game/ or app/) and import it from there.',
      from: {},
      to: { path: '^src/main\\.ts$' },
    },
  ],
  options: {
    parser: 'swc',
    includeOnly: '^src/',
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: { extensions: ['.ts', '.js'] },
  },
};
