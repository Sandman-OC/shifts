// Covers the approved plan's rule that a check fails when a tracked file holds
// a name from the private, git-ignored roster. It builds a throwaway git
// repository so the check reads real tracked and ignored files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const script = join(import.meta.dirname, '..', 'scripts', 'check-private-names.mjs');

function project(files) {
  const dir = mkdtempSync(join(tmpdir(), 'shifts-names-'));
  const git = (...args) => execFileSync('git', args, { cwd: dir });
  git('init', '-q');
  git('config', 'core.autocrlf', 'false');
  writeFileSync(join(dir, '.gitignore'), 'private/\n');
  mkdirSync(join(dir, 'private'));
  writeFileSync(join(dir, 'private', 'roster.csv'), 'person,date,start,end,type\nRowan Ellery,28/12/2026,9am,5:30pm,Live chat\n');
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  git('add', '-A');
  return dir;
}

const check = (dir) => spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });

test('passes when tracked files hold only made-up names', (t) => {
  const dir = project({ 'demo.js': "export const names = ['Alex Rivera'];\n" });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = check(dir);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /hold none of 1 private names/);
});

test('fails, without printing the name, when a tracked file holds a private name in any case or spacing', (t) => {
  const dir = project({ 'demo.js': "export const me = 'rowan   ELLERY';\n" });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = check(dir);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /private name in tracked file: demo\.js/);
  assert.doesNotMatch(run.stderr + run.stdout, /rowan/i);
});
