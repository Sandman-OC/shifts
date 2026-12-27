// Fails when a tracked file holds a name from a real roster. Real rosters
// live only in private/, which git ignores. Every line of private/names.txt is
// a name, and so is the first cell of each line of any .csv, .tsv or .txt in
// private/. A tracked file fails when it holds one of those full names,
// whatever its case or spacing.
//
//   node scripts/check-private-names.mjs [project folder]
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

export function privateNames(privateDir) {
  if (!existsSync(privateDir)) return [];
  const names = new Set();
  for (const entry of readdirSync(privateDir)) {
    if (!/\.(txt|csv|tsv)$/i.test(entry)) continue;
    const path = join(privateDir, entry);
    if (!statSync(path).isFile()) continue;
    for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
      const first = line.split(/[,\t]/)[0].replace(/^"|"$/g, '').trim().replace(/\s+/g, ' ');
      // A name has at least two words; a single word such as a header
      // ("person") or a lone first name would match far too much code.
      if (first.split(' ').length >= 2 && /^[\p{L}' .-]+$/u.test(first)) names.add(first);
    }
  }
  return [...names];
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function findNames(files, names, read) {
  if (!names.length) return [];
  const pattern = new RegExp(names.map((n) => n.split(' ').map(escape).join('\\s+')).join('|'), 'giu');
  const hits = [];
  for (const file of files) {
    const text = read(file);
    if (text === null) continue;
    for (const m of text.matchAll(pattern)) hits.push({ file, name: m[0] });
  }
  return hits;
}

export function trackedFiles(project) {
  return execFileSync('git', ['ls-files', '-z', '--', '.'], { cwd: project, encoding: 'utf8' })
    .split('\0').filter(Boolean);
}

function main() {
  const project = resolve(process.argv[2] ?? join(import.meta.dirname, '..'));
  const names = privateNames(join(project, 'private'));
  const files = trackedFiles(project);
  const read = (file) => {
    const buf = readFileSync(join(project, file));
    // Binary files (icons) cannot hold a typed name.
    return buf.includes(0) ? null : buf.toString('utf8');
  };
  const hits = findNames(files, names, read);
  if (hits.length) {
    // The name itself is not printed, so this output is safe to share.
    for (const { file } of hits) console.error(`private name in tracked file: ${file}`);
    console.error(`check-private-names: ${hits.length} match(es); take the real names out before committing.`);
    process.exit(1);
  }
  console.log(`check-private-names: ${files.length} tracked files hold none of ${names.length} private names.`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) main();
