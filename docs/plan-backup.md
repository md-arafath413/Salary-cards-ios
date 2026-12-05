# Plan: automatic backup to iCloud or Google Drive (saved, not built) — requested Dec 5, 2026

Pocket already syncs live to Firebase. This adds dated copies you can restore, plus a copy outside Firebase.

## 1. Daily snapshots inside Pocket (automatic, no setup)
- First time Pocket opens each day, and right before any statement upload, it saves a snapshot to users/{uid}/backups/{date}.
- Keeps the last 30. Settings › Backup lists them by date ("Restore 3 Dec").
- Protects against a bad import or a wrong delete.

## 2. iCloud Drive (automatic, one-time Shortcut, recommended for iPhone)
- A web app can't write to iCloud by itself; an iOS Shortcuts personal automation can, without any tap.
- Pocket keeps the latest snapshot in a key-protected doc: users/{uid}/bk/{shortcut key} (field "json").
- New Firestore rule: allow get on /users/{uid}/bk/{key} only if key == meta/shortcut.k (the same secret the SMS shortcut uses). "Check connection" shows the updated rules to paste.
- Shortcut (4 actions): Get contents of URL (the bk doc) → Get dictionary value fields.json.stringValue → Make text file "Pocket backup <date>.json" → Save file to iCloud Drive/Pocket (no "ask where").
- Automation: Time of day, daily 23:30, Run immediately.
- Pocket shows the URL and step list with Copy buttons, and "Last iCloud backup" (the shortcut pings a tiny inbox entry after saving).
- Watch: Firestore doc limit 1 MB; warn if the backup gets close and split into two docs.

## 3. Google Drive (optional)
- Google sign-in with the drive.file scope; Pocket writes "Pocket backups/Pocket-YYYY-MM-DD.json", keeps 30.
- Needs, once: Drive API enabled and md-arafath413.github.io added as an authorised origin in Google Cloud for finance-tracker-c993d.
- On iPhone Safari the Google token lasts 1 hour and silent refresh is usually blocked, so it's "one tap when Pocket asks", not fully automatic. That's why iCloud via Shortcut is the main route.

## Restore
- Settings › Backup › pick a date or open a .json file from Files/Drive → preview (accounts, transactions, date) → Restore. The current data is snapshotted first, so a restore can be undone.
