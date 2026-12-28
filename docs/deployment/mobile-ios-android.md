# ETHIO LIVESTOCK AI — iPhone (iOS) & Android Native App Guide

ETHIO LIVESTOCK AI uses **Capacitor** (`apps/web/capacitor.config.ts`) to package the React 19 + IndexedDB offline-first PWA into native iPhone (`ios/`) and Android (`android/`) applications sharing 100% of the 7-language UI, Ethiopian calendar, and offline sync engine.

## 1. API Endpoint Configuration for Mobile Builds
In `apps/web/.env.production` (or when building for mobile), set `VITE_API_BASE_URL` to your deployed Cloudflare Workers API URL:
```bash
VITE_API_BASE_URL=https://api.ethiolivestock.et
```

## 2. Sync Web Bundle to Native Projects
```bash
npm run build
npm run mobile:sync
```

## 3. Build Android App (`.apk` / `.aab`)
Requires Android Studio / Android SDK (`ANDROID_HOME` configured):
```bash
# Open in Android Studio
npm run mobile:android

# Or build release APK / AAB via Gradle
cd apps/web/android
./gradlew assembleRelease   # APK
./gradlew bundleRelease     # Play Store AAB
```
Configured permissions in `android/app/src/main/AndroidManifest.xml`:
- `INTERNET`, `ACCESS_NETWORK_STATE` (API & offline sync)
- `CAMERA` (QR code scanning & animal/farm photos)
- `ACCESS_FINE_LOCATION` (optional GPS for Extension field visits with consent)

## 4. Build iPhone / iPad App (`.ipa`)
Requires macOS with Xcode & CocoaPods:
```bash
# Open in Xcode
npm run mobile:ios
```
In Xcode:
1. Select the `App` target and configure your Apple Developer Signing Team (`et.ethiolivestock.ai`).
2. Verify `Info.plist` includes `NSCameraUsageDescription` and `NSLocationWhenInUseUsageDescription`.
3. Select **Product → Archive** to distribute via TestFlight or the App Store.
