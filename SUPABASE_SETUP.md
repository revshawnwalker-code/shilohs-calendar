# Shiloh Connect — Supabase Setup

Shiloh Connect (the `connect/` sign-up page and `admin/` dashboard) needs a
free [Supabase](https://supabase.com) project to store contacts. This is a
one-time setup — after this, the site works entirely as static pages on
GitHub Pages, no server to run or maintain.

## 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and create a free account.
2. Create a new project (any name, e.g. "Shiloh Connect"). Pick a strong
   database password and save it somewhere safe — you likely won't need it
   again, but it's your project's master key.
3. Wait a minute or two for the project to finish provisioning.

## 2. Create the database tables

1. In your Supabase project, open **SQL Editor** (left sidebar) → **New query**.
2. Open [`sql/schema.sql`](sql/schema.sql) from this repo, copy the whole
   file, paste it into the SQL editor, and click **Run**.
3. This creates the `contacts`, `groups`, `contact_groups`, `messages`, and
   `settings` tables, sets up security (Row Level Security) so only signed-in
   admins can read/write contacts directly, seeds the default groups
   (Members, Visitors, Leadership, etc.), and creates a public `branding`
   storage bucket for the church logo.
4. It's safe to re-run this script later (e.g. after pulling an update) — it
   only creates things that don't already exist.

## 3. Create your admin login

1. In Supabase, open **Authentication → Users → Add user → Create new user**.
2. Enter the email and password the church office/pastor will use to sign
   in to `/admin/`.
3. Turn **on** "Auto Confirm User" so the account is usable immediately
   (there's no email-sending set up yet to confirm it otherwise).
4. Add more admin users the same way if more than one person needs access.

## 4. Get your API keys

1. In Supabase, open **Project Settings → API**.
2. Copy the **Project URL** and the **anon / public** key.
   (Never copy the `service_role` key into this project — it must stay
   secret and has no place in a static site.)

## 5. Configure the site

1. Open [`js/config.js`](js/config.js) in this repo.
2. Fill in:
   ```js
   SUPABASE_URL: 'https://xxxxxxxx.supabase.co',
   SUPABASE_ANON_KEY: 'eyJ...',
   ```
3. Update `WEBSITE_URL` and `SIGNUP_URL` if your GitHub Pages URL is
   different from the default already in the file.
4. Commit and push. The existing GitHub Action rebuilds and redeploys the
   site automatically within a minute or two.

## 6. Try it out

- **Sign up:** visit `/connect/` on your phone and submit the form.
- **Admin dashboard:** visit `/admin/login.html`, sign in with the account
  from step 3, and confirm the new contact shows up on the Dashboard and
  Contacts pages.
- **QR code:** visit `/admin/qr-code.html` to download or print the QR code,
  or `/admin/sign.html` for the ready-to-print church sign.

## About sending real emails/texts

The Communication Center lets an admin compose and preview a message today,
but sending is intentionally turned off until a provider is connected — it
shows "Messaging integration required before messages can be sent" and saves
the message as a draft instead. Because the anon key used by this static
site can't safely hold provider secrets (Twilio auth tokens, Resend/SendGrid
API keys), wiring up real sending later means adding a small **Supabase Edge
Function** that holds those secrets server-side and is called from the
"Send Message" button — the `messages` table already logs everything needed
(channel, audience, subject, body) to build that function against.

## Security notes

- The `anon` key in `js/config.js` is meant to be public — it's restricted
  by the Row Level Security policies in `sql/schema.sql`, not by being
  secret. Never put your `service_role` key in this repo.
- The public sign-up and preferences pages never touch the `contacts` table
  directly — they call two narrow database functions
  (`submit_shiloh_connect_signup`, `update_shiloh_connect_preferences`)
  that do exactly one thing each.
- Only signed-in Supabase Auth users (created in step 3) can read, edit, or
  export the contacts list.
