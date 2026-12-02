#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import zlib from 'node:zlib';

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

  // Disable iOS Shake-to-Undo ("Undo Typing" / "Cancel what you just typed") natively in AppDelegate
  const appDelegatePath = path.join(rootDir, 'ios', 'App', 'App', 'AppDelegate.swift');
  if (fs.existsSync(appDelegatePath)) {
    let swift = fs.readFileSync(appDelegatePath, 'utf8');
    if (!swift.includes('applicationSupportsShakeToEdit')) {
      const injected = swift.replace(
        /(func\s+application\([^\)]*didFinishLaunchingWithOptions[^\)]*\)\s*->\s*Bool\s*\{)/,
        `$1\n        application.applicationSupportsShakeToEdit = false`
      );
      if (injected !== swift && !dryRun) {
        fs.writeFileSync(appDelegatePath, injected, 'utf8');
        console.log(' - Patched iOS AppDelegate.swift to disable native Shake-to-Undo popup');
      }
    }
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

function upscalePng2x(pngBuf) {
  try {
    // Parse IHDR and IDAT from RGBA PNG (filter types 0..4 supported)
    let offset = 8;
    let width = 0, height = 0, colorType = 0;
    const idatParts = [];
    while (offset < pngBuf.length) {
      const len = pngBuf.readUInt32BE(offset);
      const type = pngBuf.subarray(offset + 4, offset + 8).toString('ascii');
      const data = pngBuf.subarray(offset + 8, offset + 8 + len);
      if (type === 'IHDR') {
        width = data.readUInt32BE(0);
        height = data.readUInt32BE(4);
        colorType = data[9];
      } else if (type === 'IDAT') {
        idatParts.push(data);
      } else if (type === 'IEND') {
        break;
      }
      offset += 12 + len;
    }
    if (!width || !height || colorType !== 6) return pngBuf;

    const raw = zlib.inflateSync(Buffer.concat(idatParts));
    const bpp = 4;
    const srcStride = width * bpp;
    const decoded = Buffer.alloc(height * srcStride);
    const paeth = (a, b, c) => {
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      if (pa <= pb && pa <= pc) return a;
      if (pb <= pc) return b;
      return c;
    };

    for (let y = 0; y < height; y++) {
      const filterType = raw[y * (srcStride + 1)];
      const rowIn = y * (srcStride + 1) + 1;
      const rowOut = y * srcStride;
      for (let x = 0; x < srcStride; x++) {
        const filt = raw[rowIn + x];
        const a = x >= bpp ? decoded[rowOut + x - bpp] : 0;
        const b = y > 0 ? decoded[(y - 1) * srcStride + x] : 0;
        const c = (x >= bpp && y > 0) ? decoded[(y - 1) * srcStride + x - bpp] : 0;
        let val = filt;
        if (filterType === 1) val = filt + a;
        else if (filterType === 2) val = filt + b;
        else if (filterType === 3) val = filt + ((a + b) >> 1);
        else if (filterType === 4) val = filt + paeth(a, b, c);
        else if (filterType !== 0) return pngBuf;
        decoded[rowOut + x] = val & 0xff;
      }
    }

    const w2 = width * 2;
    const h2 = height * 2;
    const dstStride = w2 * bpp;
    const outRaw = Buffer.alloc((dstStride + 1) * h2);

    for (let y = 0; y < h2; y++) {
      const sy = y >> 1;
      const srcRowOff = sy * srcStride;
      const dstRowOff = y * (dstStride + 1);
      outRaw[dstRowOff] = 0;
      for (let x = 0; x < w2; x++) {
        const sx = x >> 1;
        const sp = srcRowOff + sx * bpp;
        const dp = dstRowOff + 1 + x * bpp;
        outRaw[dp] = decoded[sp];
        outRaw[dp + 1] = decoded[sp + 1];
        outRaw[dp + 2] = decoded[sp + 2];
        outRaw[dp + 3] = decoded[sp + 3];
      }
    }

    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c >>> 0;
    }
    const crc32 = (b) => {
      let c = 0xffffffff;
      for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
    const makeChunk = (t, d) => {
      const tb = Buffer.from(t, 'ascii');
      const lb = Buffer.alloc(4);
      lb.writeUInt32BE(d.length, 0);
      const cb = Buffer.alloc(4);
      cb.writeUInt32BE(crc32(Buffer.concat([tb, d])), 0);
      return Buffer.concat([lb, tb, d, cb]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w2, 0);
    ihdr.writeUInt32BE(h2, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    const compressed = zlib.deflateSync(outRaw, { level: 6 });
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      makeChunk('IHDR', ihdr),
      makeChunk('IDAT', compressed),
      makeChunk('IEND', Buffer.alloc(0))
    ]);
  } catch {
    return pngBuf;
  }
}

function patchAndroidAppIcons() {
  const icon512 = path.join(rootDir, 'public', 'icon-512.png');
  const icon192 = path.join(rootDir, 'public', 'icon-192.png');
  const resDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
  if (!fs.existsSync(icon512) || !fs.existsSync(resDir) || dryRun) return;

  const mipmapDirs = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];
  let copied = 0;
  for (const dirName of mipmapDirs) {
    const targetDir = path.join(resDir, dirName);
    if (!fs.existsSync(targetDir)) continue;
    const srcIcon = (dirName === 'mipmap-mdpi' || dirName === 'mipmap-hdpi') && fs.existsSync(icon192)
      ? icon192
      : icon512;
    for (const fileName of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
      fs.copyFileSync(srcIcon, path.join(targetDir, fileName));
      copied++;
    }
  }

  // Ensure drawable*/ic_launcher_foreground.png & adaptive icon XMLs never fall back to Capacitor vector
  for (const entry of fs.readdirSync(resDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith('drawable')) {
      const subDir = path.join(resDir, entry.name);
      const fgXml = path.join(subDir, 'ic_launcher_foreground.xml');
      if (fs.existsSync(fgXml)) fs.unlinkSync(fgXml);
      const fgPng = path.join(subDir, 'ic_launcher_foreground.png');
      if (fs.existsSync(fgPng) || entry.name === 'drawable') {
        fs.copyFileSync(icon512, fgPng);
        copied++;
      }
      const splashPng = path.join(subDir, 'splash.png');
      if (fs.existsSync(splashPng)) {
        fs.copyFileSync(icon512, splashPng);
        copied++;
      }
    }
  }

  const anyDpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(anyDpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`;
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');

  const valuesDir = path.join(resDir, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  const bgPath = path.join(valuesDir, 'ic_launcher_background.xml');
  fs.writeFileSync(
    bgPath,
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#050811</color>\n</resources>\n`,
    'utf8'
  );
  if (copied > 0) {
    console.log(` - Patched Android launcher, adaptive XML & splash icons (${copied} assets) with CRAZYFOOTBALL crest`);
  }
}

function patchIosAppIcons() {
  const icon512Path = path.join(rootDir, 'public', 'icon-512.png');
  const appIconDir = path.join(rootDir, 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset');
  if (!fs.existsSync(icon512Path) || !fs.existsSync(appIconDir) || dryRun) return;

  const png512 = fs.readFileSync(icon512Path);
  const png1024 = upscalePng2x(png512);
  const targetIcon = path.join(appIconDir, 'AppIcon-512@2x.png');
  fs.writeFileSync(targetIcon, png1024);

  const contentsPath = path.join(appIconDir, 'Contents.json');
  fs.writeFileSync(
    contentsPath,
    JSON.stringify(
      {
        images: [
          {
            filename: 'AppIcon-512@2x.png',
            idiom: 'universal',
            platform: 'ios',
            size: '1024x1024'
          }
        ],
        info: {
          author: 'xcode',
          version: 1
        }
      },
      null,
      2
    ),
    'utf8'
  );

  // Overwrite Splash.imageset PNGs so exiting / task-switching / launching never shows the default Capacitor splash logo
  const splashDir = path.join(rootDir, 'ios', 'App', 'App', 'Assets.xcassets', 'Splash.imageset');
  if (fs.existsSync(splashDir)) {
    for (const fileName of fs.readdirSync(splashDir)) {
      if (fileName.toLowerCase().endsWith('.png')) {
        fs.writeFileSync(path.join(splashDir, fileName), png1024);
      }
    }
  }

  // Match LaunchScreen.storyboard background to CRAZYFOOTBALL dark stadium obsidian (#050811)
  const storyboardPath = path.join(rootDir, 'ios', 'App', 'App', 'Base.lproj', 'LaunchScreen.storyboard');
  if (fs.existsSync(storyboardPath)) {
    let sb = fs.readFileSync(storyboardPath, 'utf8');
    sb = sb.replace(/systemBackgroundColor/g, 'customColorSpace');
    sb = sb.replace(
      /<color\s+key="backgroundColor"[^>]*\/>/g,
      '<color key="backgroundColor" red="0.02" green="0.031" blue="0.067" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>'
    );
    fs.writeFileSync(storyboardPath, sb, 'utf8');
  }

  console.log(' - Patched iOS AppIcon (1024x1024), Splash.imageset & LaunchScreen with CRAZYFOOTBALL crest');
}

function main() {
  console.log('==============================================');
  console.log(' CRAZYFOOTBALL v1.0.9 — Mobile Sync Utility');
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
    patchAndroidAppIcons();
  }

  if (wantIos) {
    if (!ensureDirExists('ios')) {
      run('npx cap add ios');
    }
    run('npx cap sync ios');
    patchIosFullscreen();
    patchIosAppIcons();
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
