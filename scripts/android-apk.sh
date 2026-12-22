#!/usr/bin/env bash
# Gera o APK de teste da Academy com um comando: npm run android:apk
# Requer Node, JDK 21, Android SDK (ANDROID_HOME) e Python 3 + Pillow.
set -euo pipefail
cd "$(dirname "$0")/.."

npm run build
if [ ! -d android ]; then
  npx cap add android
fi
npx cap sync android
python3 scripts/gerar-icones-android.py
cp android/app/src/main/res/drawable-port-xhdpi/splash.png \
   android/app/src/main/res/drawable/splash.png

cd android
if [ -x ./gradlew ] && [ -f gradle/wrapper/gradle-wrapper.jar ]; then
  ./gradlew assembleDebug --console=plain
else
  gradle assembleDebug --console=plain
fi
echo "APK: android/app/build/outputs/apk/debug/app-debug.apk"
