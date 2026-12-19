// PostToolUse hook (Edit|Write): formats the edited file with the repo's own Prettier. Quiet, and never blocks.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const FORMATTED_EXTENSIONS = new Set(['.ts', '.css', '.html', '.json', '.md']);

async function formatEditedFile() {
  const payload = JSON.parse(readFileSync(0, 'utf8'));
  const filePath = payload.tool_input?.file_path;
  const repoRoot = resolve(process.env.CLAUDE_PROJECT_DIR || payload.cwd || '.');
  if (!filePath || !FORMATTED_EXTENSIONS.has(extname(filePath).toLowerCase())) return;
  const absolutePath = resolve(repoRoot, filePath);
  if (!isInside(absolutePath, repoRoot) || /[\\/]node_modules[\\/]/.test(absolutePath)) return;
  const prettier = await import(pathToFileURL(join(repoRoot, 'node_modules', 'prettier', 'index.mjs')).href);
  const fileInfo = await prettier.getFileInfo(absolutePath, { ignorePath: join(repoRoot, '.prettierignore') });
  if (fileInfo.ignored || !fileInfo.inferredParser) return;
  const options = (await prettier.resolveConfig(absolutePath)) ?? {};
  const source = readFileSync(absolutePath, 'utf8');
  const formatted = await prettier.format(source, { ...options, filepath: absolutePath });
  if (formatted !== source) writeFileSync(absolutePath, formatted);
}

function isInside(absolutePath, repoRoot) {
  const path = absolutePath.toLowerCase();
  const root = repoRoot.toLowerCase();
  return path.startsWith(root + '\\') || path.startsWith(root + '/');
}

// Any failure (a syntax error mid-edit, Prettier missing) is ignored: the full check catches formatting later.
formatEditedFile().catch(() => {});
