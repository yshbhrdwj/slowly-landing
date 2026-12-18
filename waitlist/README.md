# Waitlist setup

The form submits to the Apps Script web app configured in `index.html`. The
script stores one normalized email per signup in the `Waitlist` tab. It skips
duplicates and honeypot submissions and limits the number of requests per minute.

## Verify before publishing

The deployment URL came from draft PR #3. Its owner and target Sheet cannot be
verified from Git. The owner should match the configured URL in Apps Script’s
Manage deployments screen, confirm the target Sheet is owned by Slowly Health,
and deploy the script in this directory. If the verified URL differs, update
`index.html` before publication.

1. In the Apps Script project settings, set the `WAITLIST_SHEET_ID` script
   property to the ID of the private Slowly Health Sheet. The script opens this
   Sheet explicitly because Apps Script web apps have no active spreadsheet.
2. Deploy `apps-script.gs` as a web app that executes as the owner and accepts
   public signups. Keep the Sheet shared only with authorized maintainers.
3. Confirm that removal requests can reach the configured support address.
4. After publication, Yash submits the first real signup and confirms a single
   row with only an email. To fulfill a removal request, delete the matching row.

## Local tests

Start Jekyll locally as described in the root README. The browser test intercepts
all Apps Script requests. The script tests use an in-memory Sheet.

```sh
node --test waitlist/apps-script.test.cjs
node waitlist/verify-browser.cjs http://127.0.0.1:4173
```
