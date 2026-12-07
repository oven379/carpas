#!/usr/bin/env bash
set -euo pipefail
project_dir="$(cd "$(dirname "$0")/.." && pwd)"
cd "$project_dir"
export DEVELOPER_DIR="${CARPAS_DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
export EXPO_PUBLIC_API_BASE_URL="${EXPO_PUBLIC_API_BASE_URL:-https://back.carpasss.ru/api}"
mkdir -p build artifacts
npx expo prebuild --platform ios --no-install
(cd ios && pod install)
xcodebuild -workspace ios/Carpas.xcworkspace -scheme Carpas -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath build/ios-simulator -jobs 4 \
  CODE_SIGNING_ALLOWED=YES CODE_SIGN_IDENTITY=- ONLY_ACTIVE_ARCH=YES IPHONEOS_DEPLOYMENT_TARGET=15.1 \
  > build/ios-simulator.log 2>&1 || { tail -80 build/ios-simulator.log; exit 1; }
printf 'Simulator app: %s\n' "$project_dir/build/ios-simulator/Build/Products/Release-iphonesimulator/Carpas.app"
