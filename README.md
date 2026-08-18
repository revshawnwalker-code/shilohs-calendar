# Shiloh Baptist Church Website

The website for Shiloh Baptist Church (Scranton, PA), including a public
calendar feed for virtual office hours, services, and other events.
Congregation members subscribe once and it stays automatically up to date.

## For the congregation

Visit **https://revshawnwalker-code.github.io/shilohs-calendar/** for service
times, location, and contact info. From there, follow the "Calendar" link
and tap "Subscribe" to keep your calendar app up to date automatically.

## To update the homepage

Edit [`index.html`](index.html) directly (service times, address, phone,
about text) and commit/push — it's plain HTML, no build step required.

## To update the schedule

**Easiest way (phone-friendly):** open the [GitHub mobile app](https://github.com/mobile),
go to this repo → **Issues** → **New issue** → **Add a Calendar Event**, fill in the form,
and submit. It's added automatically — no editing files required.

**Manual way:**

1. Edit [`events.yaml`](events.yaml) — add, remove, or change any event under `events:`.
   (You can edit it directly on github.com by clicking the pencil icon on the file.)
2. Commit and push (or commit directly on github.com).
3. A GitHub Action automatically rebuilds `calendar.ics` and the site within a
   minute or two of your push.
4. Subscribed calendars (Apple/Google/Outlook) check the feed for updates every
   few hours, not instantly — that's how every calendar subscription works,
   not a limitation of this project specifically.

### Event format

```yaml
- title: "Virtual Office Hours"
  description: "Optional details, e.g. a Zoom link"
  location: "https://zoom.us/j/..."
  start: "2026-07-28T14:00:00"   # local time, no timezone suffix
  end: "2026-07-28T15:00:00"
  recurrence: "WEEKLY"           # omit for a one-time event
  until: "2027-07-27"            # optional end date for a recurring event
```

## Local development

```bash
pip install pyyaml tzdata
python generate_ics.py
```

This regenerates `calendar.ics` from `events.yaml` so you can check it before pushing.

## Shiloh Connect (digital sign-up + admin dashboard)

The `connect/` and `admin/` folders are **Shiloh Connect** — a mobile-first
digital sign-up sheet (replacing paper sign-up sheets) with a
password-protected admin dashboard for managing contacts, groups, and a
Communication Center for future email/text messaging.

- `connect/index.html` — the public "Stay Connected With Shiloh" sign-up
  page a QR code points to.
- `connect/preferences.html` — self-service communication preferences /
  unsubscribe.
- `admin/` — the admin dashboard (contacts, groups, communication center,
  QR code + printable sign, settings). Sign in at `admin/login.html`.

It needs a one-time, free [Supabase](https://supabase.com) setup before it
can store contacts — see **[SUPABASE_SETUP.md](SUPABASE_SETUP.md)** for the
full walkthrough. Until that's done, both the sign-up page and admin
dashboard show a "setup needed" notice instead of erroring.
