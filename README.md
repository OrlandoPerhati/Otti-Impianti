# Ottoimpianti Mobile — V1 Foundation

A real React Native / Expo foundation for an electrical-installation company.

## What exists in V1

- iPhone + Android project structure
- Worker and admin interfaces
- Secure login architecture
- Role comes from the database — users do not choose "Admin"
- Worker daily report workflow
- Cantieri
- Inventory / magazzino
- Worker list
- Supabase/PostgreSQL schema
- Row Level Security policies
- Transactional report approval -> inventory movements
- Audit log foundation
- Demo mode so the UI runs before Supabase is connected

## Recommended environment

Expo SDK 57 is the current stable SDK used by this project.

Use Node.js 22.13+.

## 1. Install

```bash
npm install
```

If Expo reports dependency-version mismatches, run:

```bash
npx expo install --fix
```

## 2. Configure environment

Copy:

```bash
cp .env.example .env
```

At first you can leave:

```env
EXPO_PUBLIC_DEMO_MODE=true
```

This lets you preview the app without a database.

## 3. Start

```bash
npx expo start
```

Install Expo Go on your phone and scan the QR code, or use an Android/iOS simulator.

## 4. Preview accounts

When demo mode is enabled the login page contains DEVELOPMENT-ONLY buttons:

- Demo proprietario
- Demo tecnico

These buttons are not intended for production.

## 5. Connect Supabase

1. Create a Supabase project.
2. Open SQL Editor.
3. Run `supabase/001_schema.sql`.
4. Put the project's URL and publishable key in `.env`.
5. Set `EXPO_PUBLIC_DEMO_MODE=false`.
6. Create the owner's account in Supabase Authentication.
7. In SQL Editor, promote that account to admin:

```sql
update public.profiles
set role = 'admin'
where id = (
  select id from auth.users where email = 'OWNER_EMAIL_HERE'
);
```

Never put Supabase's `service_role` key in this app.

## Important

V1 is the secure foundation, not the finished production app.

Before production we still need:

- Admin employee invitations via a protected Edge Function
- Photo uploads to a private Storage bucket
- Report approval screen
- Offline report queue / sync
- Push notifications
- Strong production monitoring
- Automated backup/recovery configuration
- Privacy/GDPR review
- Store builds and signing
- Testing on real iPhones and Android devices

Read `SECURITY.md` before connecting real company data.
