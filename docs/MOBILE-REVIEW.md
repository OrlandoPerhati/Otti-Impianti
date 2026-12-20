Current visual update — 16 November 2026: the app uses the user-selected
single light-grey/slate glass palette. Theme switching and palette choices
are removed, and the top-right icon space is empty. Account/security/privacy
features and previous fixes remain. THEME-REVIEW.md records the current checks;
earlier appearance follow-ups below describe superseded versions.

# Otti Impianti mobile review

Updated 15 November 2026. This package includes the mobile layout changes and the monthly-hours Home button change.

## What changed

- Keyboard avoidance in shared screens and forms on iOS and edge-to-edge Android; consistent form scrolling and usable taps while typing.
- Safe-area handling avoids adding a second bottom inset above the tab bar; password changes now also use a safe area.
- Scrollable administrator profile and shared dialogs, including on short screens.
- Dashboard and job-site metrics adapt to narrow phones; job-site filters wrap into two columns.
- Header actions, long button labels, status badges, rows and photo grids wrap or shrink within their available space.
- Larger controls, labelled fields, explicit button semantics and clearer bottom-tab labels.
- Photo toolbar wraps, uses 48-point controls and shows touch-friendly instructions on phones.
- Matching rounded corners in swipe rows and clipped decorative backgrounds; reduced-motion handling preserved in tabs and dialogs.

## Layout review performed

Browser checks used sample data and a phone-width iframe viewport. These are responsive web checks, not iOS or Android simulator results.

| Area | Observed checks |
| --- | --- |
| Administrator dashboard | 320, 360, 390, 430, 768 and 844 CSS-pixel widths; portrait and short landscape |
| Reports | Three categories at 320 pixels; switching checked |
| Monthly hours | 320, 390 and 844 pixels; Home navigation checked |
| Job sites | Wrapped filters and detail metrics at 320 pixels; create form at 320, 390 and 844 pixels |
| Inventory | List at 320 pixels; create form at 320, 390 and 844 pixels |
| Workers | List, create form and profile layout reviewed |
| Profiles | Administrator profile scrolling in short landscape; English/Italian switching; worker profile |
| Worker home and report editor | Home at 320–430 and 844 pixels; service-call editor at 320, 390 and 844 pixels |
| Shared confirmation dialog | Long text and labels at 320 pixels and short landscape; close button reachable |
| Shared photo viewer | Sample image at 320 pixels and short landscape; zoom, reset and close |

No unintended horizontal overflow remained in the recorded checks. Closed swipe-delete controls and deliberately scrollable category bars are excluded from overflow/touch-size findings. Data-dependent screens that are unavailable in demo mode also received source review.

## Build verification

| Check | Result |
| --- | --- |
| Fresh dependency installation with the retained lockfile | Passed |
| TypeScript | Passed |
| Existing application/security tests | 47 passed, 0 failed |
| Web bundle export | Passed |
| iOS Hermes bundle export | Passed |
| Android Hermes bundle export | Passed |
| Restored dashboard viewport checks | 320, 360, 390, 430, 768 and 844 pixels: no horizontal control overflow or undersized visible controls in these checks |
| Monthly-hours Home navigation | Verified |

The source was restored after a working-session reset, the reviewed changes were reapplied, and the installation, tests and all three platform exports passed again. Final dashboard measurements are included in ops/mobile-layout-checks.json. The earlier detailed browser observations above were retained; they are not physical-device results.

## Real-device checks still required

No physical iPhone, Android phone, iOS Simulator or Android Emulator was available in this workspace. Verify installed builds on both platforms before release: keyboard focus and scrolling, notches/home indicators, large system text, camera/gallery permissions and upload, photo panning, Android Back, iOS back gesture and background/resume behavior. Bundle exports do not prove native pixel-perfect rendering.

## Installation

If the latest glass-dashboard package is installed, merge the updated src folder and app.config.js into the same inner otti-impianti project folder. Keep a copy of the previous source first. Preserve your app.json, eas.json and .env.

This mobile update adds no dependencies and needs no new Supabase migration. For mobile development, restart Expo with npx.cmd expo start --clear. For localhost web use npx.cmd expo start --web --localhost --clear. Rebuild an installed native app to include Android keyboard configuration. Existing backend rollout steps in READ-ME-FIRST.txt apply separately if they have not been completed.

## Implementation references

- [Expo keyboard handling](https://docs.expo.dev/guides/keyboard-handling/)
- [React Native ScrollView](https://reactnative.dev/docs/scrollview)
- [Safe areas](https://docs.expo.dev/versions/latest/sdk/safe-area-context/)

## Navy and cream follow-up

The complete source now includes the navy/cream glass palette. Mobile layout
fixes above remain included. THEME-REVIEW.md records the fresh theme checks;
READ-ME-FIRST.txt contains the current unified installation instructions.

## Accounts and paired themes follow-up — 16 November 2026

The current source includes account settings, password change/recovery, paired
light/dark themes and public legal pages. See ACCOUNT-UPDATE.md and
LEGAL-AND-ACCOUNT-SETUP.md for the new scope and setup. Earlier backend audit
observations remain historical. No live schema/Auth/account mutation was made
for this update. Physical-device and real Auth-flow testing remain pending.
