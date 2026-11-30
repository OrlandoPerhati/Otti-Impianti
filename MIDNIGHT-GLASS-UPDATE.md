# Midnight + Frosted Liquid Glass — 17 November 2026

This archive contains the complete Otti Impianti source project for web, Android and iOS, with the approved visual redesign. It includes the previous account editing, Google and email sign-in, reports, inventory, job sites, permissions and legal pages.

## Worker level translation patch

All five employment levels follow the English/Italian language setting in worker creation, account editing, worker profiles and lists. Existing saved codes are unchanged. Worker lists also translate legacy formatted labels and existing sample job titles.

If you already installed Midnight Glass, replace only `src` from this package. No dependency reinstall, new SQL or Supabase configuration is required for the translation patch. TypeScript, all 122 existing tests and a web bundle export passed after this change.

## Update your existing Windows project

1. Stop Expo with Ctrl+C.
2. Copy the contents of the included `otti-impianti` folder into your existing inner project folder, the one containing `package.json`. Replace the included source files, assets, package files and app configuration. Keep your existing `.env` and your EAS project/signing configuration. Avoid creating another nested project folder.
3. Open a PowerShell terminal in that folder and run:

```powershell
npm.cmd ci --include=dev
npm.cmd run typecheck
npx.cmd expo start --clear
```

Press `w` for localhost web. The clean install is required because this update adds the SDK-compatible `expo-glass-effect` package. Use both included package files together. The existing compatible Reanimated 4.5.1 / Worklets 0.10.1 versions are retained.

## Appearance

- Midnight navy `#071728`, ocean blue `#0E3A5F`, bright blue `#3B8DFF`, frosted blue `#B7D9FF`, ice blue `#E8F3FF`, cyan `#35C2FF`.
- Slow liquid gradient movement, frosted white cards, soft reflections, rounded edges and glass navigation.
- Navy primary actions; red sign-out, delete-account and delete-report controls, with red confirmation actions.
- Spring press/hover feedback and smooth existing screen transitions. Reduce Motion disables motion; background movement pauses while the app/browser is inactive. Reduce Transparency uses a solid readable surface.
- Form fields keep more opacity than decorative glass. Page headings are light against the dark workspace; card text remains navy.
- The top-right space stays empty. Account remains in the desktop sidebar footer and the rightmost mobile tab. Existing categories and screen content remain in place.

The reusable implementation is in `src/theme.ts`, `src/components/Glass.tsx`, `src/components/ui.tsx`, `src/components/HoverableRow.tsx`, `src/components/AppText.tsx`, `src/components/WorkspaceBackdrop.tsx`, and `src/hooks/useGlassPress.ts`.

## Platform behavior

Supported iOS devices use native Liquid Glass after checking both native availability APIs. Other iOS versions use Expo BlurView. Android 12 and newer use the efficient native blur method with one shared background target; older Android versions retain translucent frosted surfaces. Web uses CSS backdrop blur on the surface itself, with readable tinted surfaces when browser blur is unavailable.

Builds made before this source update do not include the new native dependency. Normal EAS preview builds include it automatically. This archive contains source, not a signed APK or IPA.

## Supabase and sign-in

No new SQL, migration or Supabase setting is required for this visual update. Backend source, authentication, account roles, data APIs and business workflows were kept unchanged. Keep your existing public Supabase environment settings and `EXPO_PUBLIC_DEMO_MODE=false` for the real app.

The login stays centered, with Google and email/password. Apple login remains hidden. Account requests continue through company administration. Existing own/other-account editing and verified email changes are included; see `PROFILE-EDITING-UPDATE.md` for those existing setup requirements.

## Share or build

To publish an updated web preview using your existing Expo account:

```powershell
npx.cmd expo export --platform web
npx.cmd eas-cli@latest deploy
```

To make an Android preview build:

```powershell
npx.cmd eas-cli@latest build --platform android --profile preview
```

Keep the same EAS project and signing key. Production publishing and real-device installation are separate from the source update.

## Verification

- Clean `npm ci --include=dev`, TypeScript and all 122 automated tests passed.
- Contrast checks cover text on composited glass, the dark gradient, navigation, hover, semantic badges and red buttons.
- Platform tests cover web without native-only APIs, Android blur, native iOS availability guards and Reduce Transparency.
- Web, Android and iOS bundle exports passed. Visual browser checks used sample data; preview exports are excluded from this source archive.
- Desktop and 390 / 360 / 320 pixel browser layouts were reviewed for login, dashboard, reports and account controls.
- The dependency audit reported zero known vulnerabilities at scan time. This is not a general security certification.

Native appearance, keyboards, system bars and physical-device interaction still need a device smoke test. No signed native build, real authentication/email test, deployment or database change was performed for the theme redesign.
