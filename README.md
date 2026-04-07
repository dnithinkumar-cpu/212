# 21 Cards scoreboard patch

This folder is a patched copy of the original `raghuramdh/scoreboard1` app.

## What changed

- Added **Single / Double** mode for each player in **Setup Players**.
- The game board now shows each player with an **S** or **D** badge.
- The **Score** settlement logic now follows this house rule:
  - the player with the **higher score** receives the difference,
  - a **single** player always pays **single count**,
  - a **double** player pays **double count only to another double**,
  - a **double** player still pays **single count** to singles.
- The existing **winner / points / kitty** logic is preserved.
- Historical games are recalculated when a player's mode is changed.

## Settlement rule used in code

For every pair of active players A and B:

- if `scoreA > scoreB`, then **B pays A**
- amount = `scoreA - scoreB`
- multiplier = `2` only when **both players are Double**
- multiplier = `1` when **either player is Single**

The app adds all pairwise settlements together to compute each player's net credit for the round.

## Files

- `index.html` – patched UI
- `scoreboard.js` – patched scoring logic
- `scoreboard.css` – small styling additions
- `changes.diff` – diff against the original repo
- `google-apps-script-backend.gs` – optional Google Sheets backend template for shared storage

## Shared live editing

The app still keeps a local browser copy, but it now also supports an optional shared backend from the home screen.

Open the **Shared Board** card and enter:

- your deployed Google Apps Script web app URL
- a board ID such as `table-1`

Once connected, the app will:

- load the latest shared board
- save every change back to Google Sheets
- poll for remote updates so multiple phones stay in sync
- let you copy a shareable link with the backend URL and board ID embedded

If the backend has no data yet, the app uploads the current local board as the first shared revision.

### Option A — recommended

Use **Firebase Realtime Database** or **Cloud Firestore** for true live sync.

### Option B — works with Google Drive access

Use the included **Google Apps Script + Google Sheet** backend.
This is a good fit if you want the data stored in your Google Drive, but it is usually **polling-based**, not as seamless as Firebase realtime listeners.

## Deploying the frontend

1. Replace the files in your GitHub repo with the patched versions in this folder.
2. Push to GitHub Pages.
3. Open the published site and clear the old local data if needed.

## Google Apps Script setup

1. Create a Google Sheet.
2. Open **Extensions > Apps Script** from that sheet.
3. Paste in `google-apps-script-backend.gs`.
4. Replace `SPREADSHEET_ID` with your sheet ID.
5. Deploy as a web app:
   - Execute as: **Me**
   - Who has access: **Anyone with the link**
6. Paste the deployed `/exec` URL into the app's **Shared Board** settings.
