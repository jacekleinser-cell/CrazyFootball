#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const rootDir = process.cwd();
const args = process.argv.slice(2);

const getArg = (prefix, fallback) => {
  const match = args.find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length) : fallback;
};

const platform = getArg('--platform=', 'all').toLowerCase(); // 'all' | 'android' | 'ios'
const skipBuild = args.includes('--skip-build');
const dryRun = args.includes('--dry-run');

function run(cmd) {
  console.log(`\n> ${cmd}`);
  if (dryRun) return;
  execSync(cmd, { stdio: 'inherit', cwd: rootDir });
}

function ensureDirExists(relPath) {
  return fs.existsSync(path.join(rootDir, relPath));
}

function main() {
  console.log('==============================================');
  console.log(' CRAZYFOOTBALL — Node.js Mobile Sync Utility');
  console.log('==============================================');
  console.log(`Target platform(s): ${platform}`);

  const nodeMajor = Number(process.versions.node.split('.')[0] || 0);
  if (nodeMajor < 22 && !dryRun) {
    throw new Error(`Node.js ${process.versions.node} detected. Capacitor 8 CLI requires Node.js >= 22.0.0. Please install Node 22 LTS from https://nodejs.org/.`);
  }

  if (!ensureDirExists('node_modules')) {
    run('npm install');
  }

  if (!skipBuild) {
    run('npm run build');
  } else if (!ensureDirExists('dist') && !dryRun) {
    throw new Error('Missing dist/ directory while --skip-build was passed.');
  }

  const wantAndroid = platform === 'all' || platform === 'android';
  const wantIos = platform === 'all' || platform === 'ios';

  if (wantAndroid) {
    if (!ensureDirExists('android')) {
      run('npx cap add android');
    }
    run('npx cap sync android');
  }

  if (wantIos) {
    if (!ensureDirExists('ios')) {
      run('npx cap add ios');
    }
    run('npx cap sync ios');
  }

  console.log('\nMobile project sync complete.');
  if (wantAndroid) console.log(' - Android project ready in ./android');
  if (wantIos) console.log(' - iOS project ready in ./ios');
}

try {
  main();
} catch (err) {
  console.error('\n[build-mobile] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
}
