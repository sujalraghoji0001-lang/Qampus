# Native Mobile Secure Wrapper Guide (Capacitor + Android)

Pure web browsers **cannot** block OS-level screenshots, hardware screen recording, Android Circle to Search, or Gemini in Chrome overlays. For institutions requiring OS-level capture blocking on mobile devices, wrap `apps/web` inside a native **Capacitor** shell rather than a Chrome Trusted Web Activity (TWA).

## Why Capacitor Instead of Chrome TWA
- Chrome owns the TWA `Activity` lifecycle and does **not** allow web origins to call `Window.setFlags(FLAG_SECURE, FLAG_SECURE)`.
- A Capacitor Android shell owns its own `MainActivity`, allowing native plugins to enforce window flags directly.

## Recommended Android Setup
1. Install Capacitor and the privacy screen plugin in a wrapper directory:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android @ionic-team/capacitor-privacy-screen
   npx cap init "Editorial Quiz Ledger" "edu.example.quizledger" --web-dir out
   npx cap add android
   ```
2. Configure `capacitor.config.ts` to point to your hosted `apps/web` URL (or bundled build) and enable `PrivacyScreen`:
   ```ts
   import type { CapacitorConfig } from '@capacitor/cli';

   const config: CapacitorConfig = {
     appId: 'edu.example.quizledger',
     appName: 'Editorial Quiz Ledger',
     server: {
       url: 'https://quiz.your-institution.edu',
       cleartext: false,
     },
     plugins: {
       PrivacyScreen: {
         enable: true,
         imageName: 'Splashscreen',
         preventScreenshots: true,
       },
     },
   };
   export default config;
   ```
3. In `android/app/src/main/java/.../MainActivity.java`, add `HIDE_OVERLAY_WINDOWS` (Android 12+ / API 31+) alongside `FLAG_SECURE`:
   ```java
   import android.os.Build;
   import android.os.Bundle;
   import android.view.WindowManager;
   import com.getcapacitor.BridgeActivity;

   public class MainActivity extends BridgeActivity {
     @Override
     public void onCreate(Bundle savedInstanceState) {
       super.onCreate(savedInstanceState);
       getWindow().setFlags(
         WindowManager.LayoutParams.FLAG_SECURE,
         WindowManager.LayoutParams.FLAG_SECURE
       );
       if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
         getWindow().setHideOverlayWindows(true);
       }
     }
   }
   ```
4. Expose the native lifecycle hook so the web app detects secure-shell status via `window.__QUIZ_SECURE_MODE__`:
   ```ts
   // Injected via Capacitor WebView evaluateJavascript on page start:
   window.__QUIZ_SECURE_MODE__ = {
     platform: 'capacitor-android',
     flagSecure: true,
     hideOverlayWindows: true,
     version: '1.0.0',
   };
   ```

## Platform Limitations (Honest Reality)
- **Android 11 (API 30) and lower:** `FLAG_SECURE` has documented edge-case limitations on some OEM builds.
- **Rooted devices / external cameras:** No software control can block a second physical camera photographing the screen or rooted OS hooks.
- **iOS:** Apple does not permit apps to fully block OS screenshots. On iOS, native wrappers listen to `UIApplication.userDidTakeScreenshotNotification` to **detect** and immediately blur or watermark content rather than prevent capture.
- **High-stakes desktop exams:** Use dedicated kiosk/lockdown browsers such as Safe Exam Browser (SEB) or Respondus LockDown Browser.
