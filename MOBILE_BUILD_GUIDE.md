# CRAZYFOOTBALL — Android (`.apk`) & iOS (`.ipa`) Build Guide

You can package **CRAZYFOOTBALL** into both an Android `.apk` and an iOS `.ipa` using Node.js + Capacitor + GitHub Actions in just a couple of clicks.

## One-Click Setup (Windows)

1. Download or unzip the latest CRAZYFOOTBALL project folder.
2. Create an empty GitHub repository (if you haven't already).
3. Double-click **`update_application.bat`** (or **`update_ipa.bat`**).
   - It automatically checks Node.js & Git, runs `npm install`, builds the Vite web bundle (`dist/`), creates/syncs the Capacitor Android & iOS projects via `node scripts/build-mobile.mjs`, and pushes the update to your GitHub repository.
   - If you also have Android Studio / `ANDROID_HOME` installed on Windows, it will automatically save a local copy to `releases\CRAZYFOOTBALL-Android.apk` too.
## Downloading Direct .apk & .ipa (NO .ZIP!)

GitHub Actions artifacts by default wrap downloads in a `.zip` archive. To get the **pure, uncompressed `.apk` and `.ipa` files directly**:

1. In your GitHub repository, look at the right sidebar (or Releases tab) and click **Releases**.
2. Under **`v1.0.0`** (or latest release), click directly on:
   - **`CRAZYFOOTBALL-Android.apk`** — downloads the standalone `.apk` directly (no extraction needed).
   - **`CRAZYFOOTBALL-iOS.ipa`** — downloads the standalone `.ipa` directly (no extraction needed).

## Installing the Files
- **Android (`.apk`)**: Tap `CRAZYFOOTBALL-Android.apk` in your Android file manager or browser downloads to install immediately.
- **iOS (`.ipa`)**: Sideload `CRAZYFOOTBALL-iOS.ipa` onto your iPhone/iPad using AltStore, Sideloadly, or Apple Configurator / Xcode.

## One-Click Setup (Windows)

1. Unzip the project folder.
2. Double-click **`update_application.bat`**.
3. It installs dependencies, compiles Vite, syncs Capacitor, and pushes to your GitHub repo.
4. GitHub Actions automatically builds and publishes the direct `.apk` and `.ipa` to your GitHub **Releases** page!

## Manual CLI Commands
```bash
npm install
npm run mobile:build
```

