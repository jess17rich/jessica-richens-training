# Jessica Richens’ Training Program

Mobile-first Next.js + Supabase app for Christopher's Nice–Cannes 2026 training block.

## What is included
- Runner login
- Coach role
- 12-week plan
- Thursday + Friday rest
- Tap to complete sessions
- Runner notes
- Coach notes
- Blue/pink mobile UI
- Garmin-ready database fields and UI slot

## Deploy

### 1) Supabase
Open your Supabase project → SQL Editor → New query.
Paste all of `supabase/setup.sql` and click Run.

### 2) Create the two users
Open Authentication → Users.
Create/sign up the runner and coach accounts.

After the coach account exists, open SQL Editor and run:

```sql
update public.profiles
set role = 'coach'
where id = (
  select id from auth.users where email = 'YOUR_COACH_EMAIL'
);
```

Replace `YOUR_COACH_EMAIL` with the actual coach email.

Christopher stays `runner` automatically.

### 3) GitHub
Upload the contents of this folder to:
https://github.com/jess17rich/jessica-richens-training

Do not upload `.env.local` if you create one locally.

### 4) Vercel
Import the GitHub repo as a new Vercel project.

Add these Environment Variables:

NEXT_PUBLIC_SUPABASE_URL
https://obvmpoeuazifwkevilxy.supabase.co

NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
sb_publishable_fjc4NMayuSUS0rAlTT2ntA_O_bD4Qmk

Then deploy.

### 5) Garmin
Garmin can be added after the Vercel URL exists. The database already has fields ready to attach Garmin activity IDs/payloads to completed sessions.

Important: never put a Supabase Secret/Service Role key in browser code or GitHub.
