# Veridex — Inter-State Scholarship Verification System

Mobile app (Expo + Supabase) that lets a student's **current, out-of-state institution** verify their enrollment and issue a **QR certificate** that the **home-state scholarship officer** can scan — even though the institution is not registered on the home-state portal.

## Roles
| Role | Can do |
|---|---|
| Student | Register, create verification request, upload documents, track status/timeline, show QR certificate, resubmit when asked |
| Institute Nodal Officer (INO) | See only own institution's requests, review documents, verify (structured form) / request more info / reject, revoke certificate |
| Scholarship Officer | Scan QR → VALID / REVOKED / NOT FOUND |
| Admin | Seeded via SQL in this version (institutions, INO authorisation) |

## Trust & security (enforced in the database, not the app)
- Every sign-up is a **student**; roles can't be self-changed (column-level privileges).
- Row Level Security: students see only their requests; an INO sees only their institution's requests; files are in a **private** bucket served via 2-minute signed URLs.
- Status changes only through database functions (state machine) — the app can't write statuses directly.
- **Duplicate detection:** one active certificate per student per academic year across all institutions and states.
- **Revocation:** a revoked certificate scans as REVOKED immediately.
- **Audit trail:** every action is written to `request_events` by the database.

## Setup
1. **Supabase → SQL Editor:** run `supabase/01_schema.sql`, `supabase/02_seed.sql`, then `supabase/04_grants.sql`.
2. **Supabase → Authentication → Sign In / Providers → Email:** turn **off** "Confirm email" (demo accounts).
3. **Supabase → Project Settings → API Keys:** copy the **publishable** key into `.env` and `eas.json` (replace `PASTE_YOUR_PUBLISHABLE_KEY_HERE`).
4. `npm install` → `npx expo start` → sign up these accounts in the app:
   `student@veridex.test`, `ino@veridex.test`, `ino2@veridex.test`, `officer@veridex.test`
5. Run `supabase/03_promote_test_users.sql` → log out and back in as each.

## Build APK
```bash
npm i -g eas-cli
eas login
eas init            # links the project to your expo.dev account
npm run build:apk   # eas build -p android --profile preview → .apk + QR on expo.dev
```

## Demo script
1. Student (Rajasthan scheme) → request at *Sahyadri Institute, Pune* → upload bonafide.
2. INO → Start review → Verify enrollment (fill form) → certificate issued.
3. Student opens request → QR certificate.
4. Officer → Scan → **VALID**.
5. INO → Revoke ("withdrew admission") → Officer scans again → **REVOKED**.
6. Student → new request at *Deccan College* (same year) → INO2 tries to verify → **Duplicate detected**.

## Stack
Expo SDK 58 · React Navigation 7 (static API: native stack + bottom tabs) · Supabase (Postgres, Auth, Storage, RLS) · expo-camera · react-native-qrcode-svg

## Project structure
```
index.ts                     entry (registerRootComponent)
src/App.tsx                  providers + navigation container
src/navigation/              static navigator: auth group + one group per role, bottom tabs
src/screens/auth|student|ino|officer|common/
src/components/              shared UI
src/lib/                     supabase client, auth context, types, data hooks
supabase/                    SQL: schema, seed, roles, grants
```
