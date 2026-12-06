#!/usr/bin/env bash
set -euo pipefail
project_dir="$(cd "$(dirname "$0")/.." && pwd)"
cd "$project_dir"
if [[ -z "${JAVA_HOME:-}" && -d '/Applications/Android Studio.app/Contents/jbr/Contents/Home' ]]; then
  export JAVA_HOME='/Applications/Android Studio.app/Contents/jbr/Contents/Home'
fi
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export EXPO_PUBLIC_API_BASE_URL="${EXPO_PUBLIC_API_BASE_URL:-https://back.carpasss.ru/api}"
mkdir -p build artifacts
(cd android && ./gradlew :app:assemblePreview --console=plain) > build/android-preview.log 2>&1 || { tail -80 build/android-preview.log; exit 1; }
cp android/app/build/outputs/apk/preview/app-preview.apk artifacts/Carpas-preview.apk
printf 'Test APK: %s\n' "$project_dir/artifacts/Carpas-preview.apk"
