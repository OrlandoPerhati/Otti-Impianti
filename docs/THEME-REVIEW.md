# Selected slate glass palette — 16 November 2026

The app now uses only the palette supplied by the user:

| Reference color | Main use |
| --- | --- |
| #06141B | Deep ink for high-emphasis details and the photo viewer |
| #11212D | Main text and important headings |
| #253745 | Primary actions, selected categories, branding and links |
| #4A5C6A | Slate accents, chart bars and hover borders |
| #9BA8AB | Mist tints, charts and secondary surfaces |
| #CCD0CF | Light-grey foundation and glass sidebar |

Lighter tints and alpha blends keep the workspace, cards, sidebar and worker
assignment panel predominantly light. A slightly deeper secondary-text tint
maintains readable contrast. Success, warning and error colors retain their
status meanings. Web backdrop blur and light native iOS card blur are retained;
Android uses translucent tinted surfaces as a lower-cost fallback.

The sun/moon control and all appearance/color selectors are removed. The shared
header's top-right area is empty. The app stays in this light palette and
retires the old stored appearance choice without changing sessions or language.
Desktop account access stays in the sidebar footer; mobile Account remains the
rightmost category. Settings, password/recovery, privacy pages and all earlier
mobile and report fixes remain included.

## Current verification

- TypeScript: passed.
- Existing application/security tests and updated color checks: 63 passed.
- Six foreground/background role checks meet 4.5:1 contrast.
- Web, iOS and Android bundle exports passed with demo mode disabled.
- Browser dashboard checks: 320, 360, 390, 430, 768 and 844 CSS-pixel widths.
- Narrow checks: account settings, security, technician home and report form.
- Technician report form also checked in short landscape.
- No measured horizontal control overflow or targets below 44 CSS pixels.
- No theme toggle or palette radio options present in account settings.
- Report keyboard focus retains a clear slate border and tinted background.
- Empty top-right header and the predominantly light desktop/mobile palette
  were visually checked with sample data.

Measurements: ops/slate-layout-checks.json. No real credentials were entered,
company account changed or database configuration modified. Real email/Auth
flows, physical phones, native keyboards and signed installs still need device
and integration testing. Earlier theme review sections in other documents are
historical and are superseded by this selected palette.
