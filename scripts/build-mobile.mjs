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

function findFiles(dir, predicate) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findFiles(full, predicate));
    } else if (predicate(full)) {
      results.push(full);
    }
  }
  return results;
}

function patchIosFullscreen() {
  const plistPath = path.join(rootDir, 'ios', 'App', 'App', 'Info.plist');
  if (!fs.existsSync(plistPath)) return;
  let content = fs.readFileSync(plistPath, 'utf8');
  let changed = false;

  const ensurePlistBool = (key, boolVal) => {
    const tag = `<${boolVal}/>`;
    const keyRegex = new RegExp(`(<key>${key}<\\/key>\\s*)<(?:true|false)\\s*\\/>`, 'i');
    if (keyRegex.test(content)) {
      const next = content.replace(keyRegex, `$1${tag}`);
      if (next !== content) {
        content = next;
        changed = true;
      }
    } else if (content.includes('</dict>')) {
      content = content.replace(
        /<\/dict>(?![\s\S]*<\/dict>)/,
        `\t<key>${key}</key>\n\t${tag}\n</dict>`
      );
      changed = true;
    }
  };

  ensurePlistBool('UIStatusBarHidden', true);
  ensurePlistBool('UIViewControllerBasedStatusBarAppearance', false);
  ensurePlistBool('UIRequiresFullScreen', true);

  if (changed && !dryRun) {
    fs.writeFileSync(plistPath, content, 'utf8');
    console.log(' - Patched iOS Info.plist to hide status bar / top clock in IPA builds');
  }
}

function patchAndroidFullscreen() {
  const stylesPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'res', 'values', 'styles.xml');
  if (fs.existsSync(stylesPath)) {
    let styles = fs.readFileSync(stylesPath, 'utf8');
    let changed = false;
    const ensureStyleItem = (name, value) => {
      if (!styles.includes(`name="${name}"`)) {
        styles = styles.replace(
          /(<style[^>]*name="AppTheme\.NoActionBar"[^>]*>)/,
          `$1\n        <item name="${name}">${value}</item>`
        );
        changed = true;
      }
    };
    ensureStyleItem('android:windowFullscreen', 'true');
    ensureStyleItem('android:windowLayoutInDisplayCutoutMode', 'shortEdges');
    if (changed && !dryRun) {
      fs.writeFileSync(stylesPath, styles, 'utf8');
      console.log(' - Patched Android styles.xml for true fullscreen & notch cutout mode');
    }
  }

  const javaDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'java');
  const mainActivities = findFiles(javaDir, (p) => /MainActivity\.(java|kt)$/.test(p));
  for (const actPath of mainActivities) {
    let src = fs.readFileSync(actPath, 'utf8');
    if (src.includes('WindowInsetsControllerCompat')) continue;

    const isKotlin = actPath.endsWith('.kt');
    if (isKotlin) {
      src = src.replace(
        /(import\s+[^\n]+\n)/,
        `$1import android.os.Bundle\nimport androidx.core.view.WindowCompat\nimport androidx.core.view.WindowInsetsCompat\nimport androidx.core.view.WindowInsetsControllerCompat\n`
      );
      const immersiveBlock = `
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        hideSystemBars()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    private fun hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }
`;
      if (src.includes('override fun onCreate')) {
        src = src.replace(/(super\.onCreate\([^)]*\))/, `$1\n        hideSystemBars()`);
        src = src.replace(/\}\s*$/, `${immersiveBlock.replace(/override fun onCreate[\s\S]*?onWindowFocusChanged/, 'override fun onWindowFocusChanged')}\n}`);
      } else {
        src = src.replace(/\}\s*$/, `${immersiveBlock}\n}`);
      }
    } else {
      src = src.replace(
        /(import\s+[^\n]+;\n)/,
        `$1import android.os.Bundle;\nimport androidx.core.view.WindowCompat;\nimport androidx.core.view.WindowInsetsCompat;\nimport androidx.core.view.WindowInsetsControllerCompat;\n`
      );
      const immersiveJava = `
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemBars();
        }
    }

    private void hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
    }
`;
      if (src.includes('onCreate(')) {
        src = src.replace(/(super\.onCreate\([^)]*\);)/, `$1\n        hideSystemBars();`);
        const helperOnly = immersiveJava.replace(/@Override\s*protected void onCreate[\s\S]*?@Override/, '@Override');
        src = src.replace(/\}\s*$/, `${helperOnly}\n}`);
      } else {
        src = src.replace(/\}\s*$/, `${immersiveJava}\n}`);
      }
    }

    if (!dryRun) {
      fs.writeFileSync(actPath, src, 'utf8');
      console.log(` - Patched ${path.basename(actPath)} with Android immersive sticky fullscreen`);
    }
  }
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
    patchAndroidFullscreen();
  }

  if (wantIos) {
    if (!ensureDirExists('ios')) {
      run('npx cap add ios');
    }
    run('npx cap sync ios');
    patchIosFullscreen();
  }

  console.log('\nMobile project sync complete.');
  if (wantAndroid) console.log(' - Android project ready in ./android (immersive fullscreen enabled)');
  if (wantIos) console.log(' - iOS project ready in ./ios (status bar / top clock hidden)');
}

try {
  main();
} catch (err) {
  console.error('\n[build-mobile] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
}
