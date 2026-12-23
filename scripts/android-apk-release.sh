#!/usr/bin/env bash
# Gera o APK release ASSINADO da Academy com um comando:
#   npm run android:apk:release
# A chave mora fora do repositório, em ~/workspace/academy-android-signing/
# (ou no caminho da variável ACADEMY_KEYSTORE_PROPERTIES). Sem ela o build
# falha de propósito: APK com assinatura divergente não instala por cima.
# Requer Node, JDK 21, Android SDK (ANDROID_HOME) e Python 3 + Pillow.
set -euo pipefail
cd "$(dirname "$0")/.."

KEYSTORE_PROPS="${ACADEMY_KEYSTORE_PROPERTIES:-$HOME/workspace/academy-android-signing/keystore.properties}"
if [ ! -f "$KEYSTORE_PROPS" ]; then
  echo "ERRO: chave de assinatura nao encontrada em $KEYSTORE_PROPS" >&2
  echo "Veja docs/ANDROID_BUILD.md, secao 'Assinatura (a chave oficial)'." >&2
  exit 1
fi
export ACADEMY_KEYSTORE_PROPERTIES="$KEYSTORE_PROPS"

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
GRADLE_ARGS=(assembleRelease --console=plain
  -Dorg.gradle.jvmargs="-Xmx2048m -Djava.net.preferIPv4Stack=true")
# Gradle instalado primeiro: o wrapper tenta baixar a distribuicao e pode
# falhar sem rede/proxy; o Gradle do sistema ja resolve.
if command -v gradle >/dev/null 2>&1; then
  gradle "${GRADLE_ARGS[@]}"
else
  ./gradlew "${GRADLE_ARGS[@]}"
fi
echo "APK release assinado: android/app/build/outputs/apk/release/app-release.apk"
