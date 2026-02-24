#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

function runGit(args) {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  if (result.status !== 0) {
    const stderr = (result.stderr || '').trim();
    throw new Error(`git ${args.join(' ')} failed${stderr ? `: ${stderr}` : ''}`);
  }
  return (result.stdout || '').trim();
}

function refExists(ref) {
  const result = spawnSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], {
    encoding: 'utf8',
    stdio: 'ignore',
  });
  return result.status === 0;
}

function pickBaseRef() {
  // Mirror Twenty's "diff with main" idea, but stay robust in local-only contexts.
  if (refExists('main')) return 'main';
  if (refExists('origin/main')) return 'origin/main';
  if (refExists('HEAD~1')) return 'HEAD~1';
  return null;
}

function mergeBaseOrRef(baseRef) {
  if (!baseRef) return null;
  const result = spawnSync('git', ['merge-base', baseRef, 'HEAD'], { encoding: 'utf8' });
  if (result.status === 0) {
    const sha = (result.stdout || '').trim();
    return sha || baseRef;
  }
  return baseRef;
}

function listChangedFiles(baseRef) {
  if (!baseRef) {
    return runGit(['ls-files']).split('\n').filter(Boolean);
  }

  // Diff the *working tree* against the merge-base so it works on:
  // - feature branches (committed changes)
  // - main branch (uncommitted changes)
  // - staged + unstaged edits
  const baseCommit = mergeBaseOrRef(baseRef);
  const out = runGit(['diff', '--name-only', '--diff-filter=ACMRTUXB', baseCommit]);
  return out ? out.split('\n').filter(Boolean) : [];
}

function filterExisting(files) {
  return files.filter((file) => existsSync(file));
}

function filterByExt(files, exts) {
  return files.filter((file) => exts.some((ext) => file.endsWith(ext)));
}

function runTool(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
}

const mode = process.argv[2];
const explicitBaseIndex = process.argv.indexOf('--base');
const explicitBase = explicitBaseIndex >= 0 ? process.argv[explicitBaseIndex + 1] : null;

if (!mode || (mode !== 'eslint' && mode !== 'prettier')) {
  console.error('Usage: node scripts/quality-diff.mjs <eslint|prettier> [--base <ref>]');
  process.exitCode = 2;
  process.exit();
}

const baseRef = explicitBase ?? pickBaseRef();
const changed = filterExisting(listChangedFiles(baseRef));
const targetFiles = filterByExt(changed, ['.ts', '.tsx']);

if (targetFiles.length === 0) {
  console.log(`quality-diff: no matching files changed${baseRef ? ` vs ${baseRef}` : ''}`);
  process.exit(0);
}

if (mode === 'eslint') {
  runTool('eslint', targetFiles);
} else {
  runTool('prettier', ['--check', ...targetFiles]);
}
