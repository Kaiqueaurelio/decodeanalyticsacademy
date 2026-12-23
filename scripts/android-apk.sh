#!/usr/bin/env bash
# Gera o APK de teste da Academy com um comando: npm run android:apk
# Requer Node, JDK 21, Android SDK (ANDROID_HOME) e Python 3 + Pillow.
set -euo pipefail
cd "$(dirname "$0")/.."

python3 scripts/gerar-icones-pwa.py
npm run build
if [ ! -d android ]; then
  npx cap add android
fi
npx cap sync android
python3 scripts/gerar-icones-android.py
cp android/app/src/main/res/drawable-port-xhdpi/splash.png \
   android/app/src/main/res/drawable/splash.png

cd android
# IPv4 nas duas JVMs: sem isso o daemon do Gradle pode morrer com
# "Could not receive a message from the daemon" (localhost -> ::1).
export GRADLE_OPTS="${GRADLE_OPTS:-} -Djava.net.preferIPv4Stack=true"
GRADLE_ARGS=(assembleDebug --console=plain
  -Dorg.gradle.jvmargs="-Xmx2048m -Djava.net.preferIPv4Stack=true")
# Gradle instalado primeiro: o wrapper tenta baixar a distribuicao e pode
# falhar sem rede/proxy; o Gradle do sistema ja resolve.
if command -v gradle >/dev/null 2>&1; then
  gradle "${GRADLE_ARGS[@]}"
else
  ./gradlew "${GRADLE_ARGS[@]}"
fi
echo "APK: android/app/build/outputs/apk/debug/app-debug.apk"
