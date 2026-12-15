@echo off
setlocal enabledelayedexpansion
title CRAZYFOOTBALL - Update Application (APK ^& IPA Builder)
cd /d "%~dp0"

echo ============================================================
echo   CRAZYFOOTBALL - Node.js + GitHub APK ^& IPA Updater
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  echo Download Node.js 22 LTS from https://nodejs.org/ and run this again.
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%V in ('node -p "process.versions.node"') do set NODE_MAJOR=%%V
if !NODE_MAJOR! LSS 22 (
  echo [ERROR] Node.js !NODE_MAJOR! detected. Capacitor 8 requires Node.js 22 or newer!
  echo Please install Node.js 22 LTS from https://nodejs.org/ and re-run this script.
  pause
  exit /b 1
)

where git >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Git is not installed or not in PATH.
  echo Download Git from https://git-scm.com/ and run this again.
  pause
  exit /b 1
)

echo [1/4] Installing npm dependencies...
call npm install --no-audit --no-fund --legacy-peer-deps
if errorlevel 1 (
  echo [ERROR] npm install failed.
  pause
  exit /b 1
)

echo.
echo [2/4] Building web assets and syncing Capacitor mobile projects...
call node scripts\build-mobile.mjs --platform=all
if errorlevel 1 (
  echo [ERROR] Mobile build/sync failed.
  pause
  exit /b 1
)

if exist "android\gradlew.bat" (
  if defined ANDROID_HOME (
    echo.
    echo [OPTIONAL] Local Android SDK detected - building local DEBUG APK ^(sideloadable^)...
    echo            For Play Store signed releases, provide keystore credentials in CI secrets or local Gradle config.
    pushd android
    call gradlew.bat assembleDebug
    popd
    if exist "android\app\build\outputs\apk\debug\app-debug.apk" (
      if not exist "releases" mkdir releases
      copy /Y "android\app\build\outputs\apk\debug\app-debug.apk" "releases\CRAZYFOOTBALL-Android-debug.apk" >nul
      copy /Y "android\app\build\outputs\apk\debug\app-debug.apk" "releases\CRAZYFOOTBALL-Android.apk" >nul
      echo [OK] Local debug APK saved to releases\CRAZYFOOTBALL-Android.apk
    )
  )
)

echo.
echo [3/4] Checking Git repository and GitHub remote...
if not exist ".git" (
  git init -b main
)

git remote get-url origin >nul 2>nul
if errorlevel 1 (
  echo.
  echo No GitHub repository remote is linked yet.
  set /p REPO_URL="Paste your GitHub repository HTTPS URL (e.g. https://github.com/YOU/crazyfootball.git): "
  if "!REPO_URL!"=="" (
    echo [INFO] No URL entered. Local build finished, skipping GitHub push.
    pause
    exit /b 0
  )
  git remote add origin "!REPO_URL!"
)

echo.
echo [4/4] Pushing update to GitHub to trigger APK ^& IPA builds...
for /f "delims=" %%N in ('git config user.name 2^>nul') do set GIT_NAME=%%N
if "!GIT_NAME!"=="" (
  git config user.name "CRAZYFOOTBALL Builder"
)
for /f "delims=" %%E in ('git config user.email 2^>nul') do set GIT_EMAIL=%%E
if "!GIT_EMAIL!"=="" (
  git config user.email "builder@crazyfootball.local"
)

git add -A
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Update CRAZYFOOTBALL v2.0.0 mobile build"
  if errorlevel 1 (
    echo [ERROR] Git commit failed. Check the error message above.
    pause
    exit /b 1
  )
) else (
  echo [INFO] No new local file changes detected - creating trigger commit for APK/IPA rebuild...
  git commit --allow-empty -m "Rebuild CRAZYFOOTBALL v2.0.0 APK & IPA"
  if errorlevel 1 (
    echo [ERROR] Git commit failed. Check the error message above.
    pause
    exit /b 1
  )
)

git push -u origin HEAD
if errorlevel 1 (
  echo.
  echo [WARN] Direct push rejected. Trying git pull --rebase before pushing again...
  git pull --rebase origin HEAD
  if errorlevel 1 (
    echo [ERROR] Rebase failed. Resolve any git conflicts and re-run this script.
    pause
    exit /b 1
  )
  git push -u origin HEAD
  if errorlevel 1 (
    echo.
    echo [ERROR] Push failed. Make sure you are signed in to Git and have access to the repository.
    pause
    exit /b 1
  )
)

for /f "delims=" %%U in ('git remote get-url origin') do set ORIGIN_URL=%%U
echo.
echo ============================================================
echo   SUCCESS! GitHub Actions is now building your APK ^& IPA!
echo ============================================================
echo  1. Open your GitHub repository: !ORIGIN_URL!
echo  2. Click the "Releases" section on the right side.
echo  3. Under v2.0.0, download your raw mobile files directly (NO .ZIP!):
echo       - CRAZYFOOTBALL-Android.apk (Android APK)
echo       - CRAZYFOOTBALL-iOS.ipa     (iOS IPA)
echo ============================================================
pause
