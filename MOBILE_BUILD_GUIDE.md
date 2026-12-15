# CRAZYFOOTBALL v2.0.0 — Android (`.apk`) & iOS (`.ipa`) Build Guide

You can package **CRAZYFOOTBALL** into both an Android `.apk` and an iOS `.ipa` using Node.js 22 + Capacitor 8 + GitHub Actions.

## One-Click Setup (Windows)

1. Download or unzip the latest **CRAZYFOOTBALL v2.0.0** project folder.
2. Create an empty GitHub repository (if you haven't already).
3. Double-click **`update_application.bat`** (or **`update_ipa.bat`**).
   - It automatically checks Node.js 22+ & Git, runs `npm install`, builds the Vite web bundle (`dist/`), creates/syncs the Capacitor Android & iOS projects via `node scripts/build-mobile.mjs`, and pushes the update to your GitHub repository.
   - If Android Studio / `ANDROID_HOME` is installed locally on Windows, it saves a local debug APK to `releases\CRAZYFOOTBALL-Android.apk`.

## Downloading Direct .apk & .ipa (NO .ZIP!)

1. In your GitHub repository, open **Releases** in the right sidebar.
2. Under **`v2.0.0`** (or latest release), click directly on:
   - **`CRAZYFOOTBALL-Android.apk`** — standalone Android APK.
   - **`CRAZYFOOTBALL-iOS.ipa`** — standalone iOS IPA.

## Debug / Sideload vs Production Release Signing

- **Default CI / Local Debug Builds**:
  - Without signing secrets configured, GitHub Actions builds a debug/sideloadable Android APK (`assembleDebug`) and an unsigned iOS `.ipa` bundle (`CODE_SIGNING_ALLOWED=NO`).
  - **Android (Sideload):** Tap `CRAZYFOOTBALL-Android.apk` on your Android phone to install.
  - **iOS (Sideload):** Sideload `CRAZYFOOTBALL-iOS.ipa` via AltStore, Sideloadly, or Xcode signing tools.
- **Production App Store / Play Store Signing** (requires your own credentials):
  - **Android Play Store Release:** Configure `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` in GitHub Repository Secrets. When all 4 secrets are set, the workflow runs `./gradlew assembleRelease` and signs the APK with your keystore.
  - **iOS App Store Release:** Open `ios/App/App.xcworkspace` in Xcode on macOS with your Apple Developer Program team, signing certificate, and provisioning profile.

## Manual CLI Commands
```bash
npm install
npm run mobile:build
```
