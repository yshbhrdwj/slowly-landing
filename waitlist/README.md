# Waitlist: Google Sheet + Apps Script

The landing-page form posts the email to a Google Apps Script web app. The script
checks it again, drops bots, and adds one row per new email to a Google Sheet you own.
Cost: free. Export: File > Download > CSV in Google Sheets.

## Set it up (about 10 minutes, in your own Google account)

1. Go to sheets.google.com and create a blank sheet. Name it "Slowly Health waitlist".
2. In the sheet: Extensions > Apps Script.
3. Delete what is in `Code.gs` and paste all of `waitlist/apps-script.gs`. Save.
4. Deploy > New deployment > gear icon > Web app.
   - Description: `waitlist v1`
   - Execute as: **Me**
   - Who has access: **Anyone** (this lets the public form post to it; it cannot read the sheet)
5. Click Deploy, allow the permissions it asks for (it needs your Sheets only), and copy the
   **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy.../exec`.
6. Send that URL back. It goes into `index.html` as the form's `action`
   (replace `WAITLIST_ENDPOINT`). It is not a secret: anyone can see it in the page.

The script creates a `Waitlist` tab with columns `email, joined_at, consent, source`
on the first sign-up.

## What it does

- Lower-cases and validates the email; rejects anything over 254 characters or starting
  with `= + - @` (spreadsheet formula injection).
- A hidden "website" field catches simple bots: they get a success reply and are not stored.
  The page also ignores submits made less than 1.5 s after it loaded.
- Stores each email once. New and repeat emails get the same reply, so the form never
  reveals who is already on the list.
- Caps the whole endpoint at 30 sign-ups a minute (Apps Script cannot see sender IPs).

## Changing the script later

Edit in Apps Script, then Deploy > Manage deployments > edit > Version: New version.
That keeps the same URL. A brand-new deployment gets a new URL, which you would then
have to update in `index.html`.

## Removing someone

Delete their row in the sheet. The privacy policy promises this on request to
the site’s configured support address.

## Test

```sh
node waitlist/apps-script.test.cjs
```
