#!/usr/bin/env node
/**
 * Kimi Code Stop hook: run the repo's scripts/check.sh before a turn ends.
 *
 * - Acts only when the working tree is dirty and the repo opted in by having
 *   scripts/check.sh, so read-only Q&A turns and other repos are untouched.
 * - Exit 2 sends the failure output (stderr) back to the model and starts a
 *   continuation turn; that turn has stop_hook_active=true and is not blocked
 *   again by Kimi Code, so one retry per turn is the natural cap.
 * - If the check cannot be started (missing bash, spawn error), fail open with
 *   exit 1: Kimi Code warns once and allows the turn to end.
 */
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

let input = '';
process.stdin.on('data', (chunk) => {
  input += chunk;
});
process.stdin.on('end', () => {
  run();
});

function run() {
  let payload;
  try {
    payload = JSON.parse(input);
  } catch {
    process.exit(0);
  }
  if (payload.stop_hook_active === true) process.exit(0);

  const cwd = payload.cwd || process.cwd();
  const checkScript = path.join(cwd, 'scripts', 'check.sh');
  if (!existsSync(checkScript)) process.exit(0);
  if (!hasChanges(cwd)) process.exit(0);

  const result = spawnSync(findBash(), [checkScript], {
    cwd,
    encoding: 'utf8',
    timeout: 280_000,
    maxBuffer: 32 * 1024 * 1024,
  });

  if (result.error) {
    console.error(`on-stop hook could not run scripts/check.sh: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status === 0) process.exit(0);

  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim();
  const tail = output.split('\n').slice(-80).join('\n').slice(-8000);
  console.error('scripts/check.sh failed:');
  if (tail) console.error(tail);
  console.error('If a check is wrong or you cannot reach something, do not work around it. Say what is blocking you.');
  console.error('Checks failed');
  process.exit(2);
}

function hasChanges(cwd) {
  const git = spawnSync('git', ['status', '--porcelain'], { cwd, encoding: 'utf8' });
  if (git.error || git.status !== 0) return true; // not a git repo: let the check run
  return git.stdout.trim().length > 0;
}

function findBash() {
  const candidates = [];
  if (process.env.KIMI_SHELL_PATH) candidates.push(process.env.KIMI_SHELL_PATH);
  if (process.platform === 'win32') {
    candidates.push(
      'C:/Program Files/Git/bin/bash.exe',
      'C:/Program Files/Git/usr/bin/bash.exe',
      'C:/Program Files (x86)/Git/bin/bash.exe',
    );
  } else {
    candidates.push('/bin/bash', '/usr/bin/bash');
  }
  return candidates.find((candidate) => existsSync(candidate)) ?? 'bash';
}
