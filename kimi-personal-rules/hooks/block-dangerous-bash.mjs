#!/usr/bin/env node
/**
 * PreToolUse block hook for the Bash tool.
 *
 * Blocks only irreversible, high-blast-radius operations. Rules are pure
 * patterns — no context judgment needed — so ordinary cleanup commands
 * (`rm -rf node_modules`, `rm -rf build/`) fall through untouched and
 * unattended (yolo/auto) runs are not interrupted.
 *
 * Blocked:
 *   - `rm` of the filesystem root, the home directory, or a system directory
 *   - destructive disk commands under `sudo` (mkfs/fdisk/shred/wipefs/parted/dd)
 *   - block-device writes via `dd of=...`
 *   - forced push (`-f`/`--force`) to main/master, and any `--force*` push
 *   - work-discarding git commands (`reset --hard`, `clean`, `checkout --`,
 *     `checkout .`, `restore`, `stash drop/clear`)
 *   - publish/merge commands (`npm publish`, `gh pr merge`)
 *
 * The permission rules in `config.toml` cover the simple direct forms; this
 * hook catches the same operations when the command has arguments with `/`
 * (picomatch `*` does not cross `/`) or is wrapped in another shell command.
 *
 * Fail-open by design: malformed input or a parse error allows the command
 * (matches the hook contract). This is a lightweight guard, not the sole
 * security barrier — real confirmation still comes from the permission system.
 */

let input = '';
process.stdin.on('data', (chunk) => {
  input += chunk;
});
process.stdin.on('end', () => {
  try {
    const payload = JSON.parse(input);
    const command = payload.tool_input?.command ?? '';
    const reason = dangerousReason(command);
    if (reason) {
      console.error(reason); // becomes the blocker message in context
      process.exit(2);
    }
  } catch {
    // Malformed payload → allow (fail-open).
  }
});

const SYSTEM_DIRS = new Set([
  '/', // filesystem root
  '/etc', '/var', '/usr', '/boot', '/bin', '/sbin', '/lib', '/lib64',
  '/dev', '/proc', '/sys', '/root',
  '/System', '/Library', '/Applications', '/Users',
]);

// Disk-destructive commands that are never a routine cleanup.
const IRREVERSIBLE_BINS = new Set(['dd', 'fdisk', 'shred', 'wipefs', 'parted', 'format']);

function dangerousReason(command) {
  const destructive = destructiveCommandReason(command);
  if (destructive) return destructive;
  const words = tokenize(command);
  if (words.length === 0) return undefined;

  if (words[0] === 'sudo') {
    const inner = words.slice(1);
    return (
      destructiveSudoReason(inner) ??
      rmReason(inner) ??
      gitReason(inner) ??
      blockDeviceReason(inner)
    );
  }
  return rmReason(words) ?? gitReason(words) ?? blockDeviceReason(words);
}

function destructiveSudoReason(words) {
  const bin = words[0] ?? '';
  if (bin.startsWith('mkfs') || IRREVERSIBLE_BINS.has(bin)) {
    return `Blocked: '${bin}' is an irreversible disk command`;
  }
  return undefined;
}

const HOME_FORMS = new Set(['~', '~/', '$HOME', '$HOME/', '$USERPROFILE', '$USERPROFILE/']);

function rmReason(words) {
  const idx = words.indexOf('rm');
  if (idx === -1) return undefined;

  const targets = [];
  let afterDoubleDash = false;
  for (const w of words.slice(idx + 1)) {
    if (w === '--') {
      afterDoubleDash = true;
      continue;
    }
    if (!afterDoubleDash && w.startsWith('-')) continue; // flags: -r, -f, -rf, ...
    targets.push(w);
  }

  for (const raw of targets) {
    const danger = rmTargetDanger(raw);
    if (danger) return danger;
  }
  return undefined;
}

function rmTargetDanger(raw) {
  if (HOME_FORMS.has(raw)) return `Blocked: rm targets the home directory '${raw}'`;
  const norm = normalize(raw);
  if (norm === '/' || norm.startsWith('/..')) {
    return `Blocked: rm targets the filesystem root '${raw}'`;
  }
  if (SYSTEM_DIRS.has(norm)) {
    return `Blocked: rm targets system directory '${raw}'`;
  }
  if (/^\/home\/[^/]+$/.test(norm)) {
    return `Blocked: rm targets a home directory '${raw}'`;
  }
  // Drive root, e.g. C:, C:\ or C:/
  if (/^[a-zA-Z]:[\\/]?$/.test(norm)) {
    return `Blocked: rm targets a drive root '${raw}'`;
  }
  return undefined;
}

const KILL_REF = new Set(['main', 'master', 'refs/heads/main', 'refs/heads/master']);

function destructiveCommandReason(command) {
  const segment = '[^;&|]*';
  const checks = [
    [new RegExp(`\\bgit\\b${segment}\\breset\\b${segment}--hard\\b`), 'Blocked: git reset --hard discards uncommitted work'],
    [new RegExp(`\\bgit\\b${segment}\\bclean\\b`), 'Blocked: git clean removes untracked files'],
    [new RegExp(`\\bgit\\b${segment}\\bcheckout\\b${segment}\\s--\\s`), 'Blocked: git checkout -- discards uncommitted work'],
    [new RegExp(`\\bgit\\b${segment}\\bcheckout\\s+\\.(?:\\s|$)`), 'Blocked: git checkout . discards uncommitted work'],
    [new RegExp(`\\bgit\\b${segment}\\brestore\\b`), 'Blocked: git restore discards uncommitted work'],
    [new RegExp(`\\bgit\\b${segment}\\bstash\\s+(?:drop|clear)\\b`), 'Blocked: dropping or clearing stashes is not recoverable'],
    [new RegExp(`\\bgit\\b${segment}\\bpush\\b${segment}(?:^|\\s)(?:-f|--force|--force-with-lease)(?:\\s|$)`), 'Blocked: force-pushing rewrites remote history'],
    [new RegExp(`\\b(?:npm|yarn|pnpm)\\s+publish\\b`), 'Blocked: publishing a release is not undoable'],
    [new RegExp(`\\bgh\\s+pr\\s+merge\\b`), 'Blocked: merging PRs is left to the user'],
  ];
  for (const [pattern, reason] of checks) {
    if (pattern.test(command)) return reason;
  }
  return undefined;
}

function gitReason(words) {
  const pushIdx = words.indexOf('push');
  if (pushIdx === -1 || !words.slice(0, pushIdx).includes('git')) return undefined;

  const rest = words.slice(pushIdx + 1);
  const forced = rest.includes('-f') || rest.some((w) => w === '--force' || w.startsWith('--force='));
  if (!forced) return undefined;

  for (const w of rest) {
    if (w.startsWith('-')) continue;
    const ref = w.includes(':') ? w.split(':').pop() : w;
    if (KILL_REF.has(ref)) {
      return `Blocked: forced push to '${ref}' (force-push rewrites remote history)`;
    }
  }
  return undefined;
}

function blockDeviceReason(words) {
  for (const w of words) {
    const m = /^of=(.+)$/.exec(w);
    if (m && /^\/dev\/(sd|nvme|hd|vd|fd|disk)/.test(m[1])) {
      return `Blocked: ${w} writes directly to a block device`;
    }
  }
  return undefined;
}

/** Quote-aware shell word splitter (best effort). */
function tokenize(s) {
  const out = [];
  const re = /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(s))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

function normalize(t) {
  let n = t.trim();
  while (n.length > 1 && (n.endsWith('/') || n.endsWith('\\'))) n = n.slice(0, -1);
  return n;
}