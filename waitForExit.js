'use strict';

const { execSync } = require('child_process');
const fs = require('fs');

function skipPause() {
  const v = process.env.RATIONALIZER_SKIP_PAUSE;
  return v === '1' || v === 'true';
}

/**
 * Blocks until the user acknowledges so a double-clicked .exe or error path does not vanish instantly.
 * Set RATIONALIZER_SKIP_PAUSE=1 for CI or scripted runs.
 */
function pauseSync() {
  if (skipPause()) return;
  try {
    if (process.platform === 'win32') {
      execSync('pause', { stdio: 'inherit' });
      return;
    }
    process.stdout.write('\nPress Enter to close... ');
    const buf = Buffer.alloc(256);
    fs.readSync(0, buf, 0, buf.length, null);
  } catch (_) {
    // No TTY / stdin closed (e.g. service or redirect)
  }
}

function exitWithPause(code) {
  pauseSync();
  process.exit(typeof code === 'number' ? code : 0);
}

module.exports = { skipPause, pauseSync, exitWithPause };
