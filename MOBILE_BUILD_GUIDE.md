# CRAZYFOOTBALL — Android (`.apk`) & iOS (`.ipa`) Build Guide

You can package **CRAZYFOOTBALL** into both an Android `.apk` and an iOS `.ipa` using Node.js + Capacitor + GitHub Actions in just a couple of clicks.

## One-Click Setup (Windows)

1. Download or unzip the latest CRAZYFOOTBALL project folder.
2. Create an empty GitHub repository (if you haven't already).
3. Double-click **`update_application.bat`** (or **`update_ipa.bat`**).
   - It automatically checks Node.js & Git, runs `npm install`, builds the Vite web bundle (`dist/`), creates/syncs the Capacitor Android & iOS projects via `node scripts/build-mobile.mjs`, and pushes the update to your GitHub repository.
   - If you also have Android Studio / `ANDROID_HOME` installed on Windows, it will automatically save a local copy to `releases\CRAZYFOOTBALL-Android.apk` too.
4. Open your GitHub repository -> **Actions** -> **Build CRAZYFOOTBALL APK & IPA**.
5. Once the workflow finishes (~2–3 minutes), scroll to **Artifacts** at the bottom and download:
   - **`CRAZYFOOTBALL-Android-APK`** (`CRAZYFOOTBALL-Android.apk`)
   - **`CRAZYFOOTBALL-iOS-IPA`** (`CRAZYFOOTBALL-iOS.ipa`)

## Installing the Files
- **Android (`.apk`)**: Transfer `CRAZYFOOTBALL-Android.apk` to your Android device and open it to install.
- **iOS (`.ipa`)**: Sideload `CRAZYFOOTBALL-iOS.ipa` onto your iPhone/iPad using AltStore, Sideloadly, or Apple Configurator / Xcode.

## Manual CLI Commands
```bash
npm install
npm run mobile:build
```
