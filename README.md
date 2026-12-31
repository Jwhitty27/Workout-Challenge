# Workout Challenge — v0.1.1

Friends' fitness challenge tracking 10,000 steps, a 40-minute workout, following your own diet, and at least seven hours of sleep. One point per completed checkbox, 4 per day, maximum 28 per week.

## Foundation

- Static responsive HTML/CSS/JavaScript, like Billable. No bundler or runtime server.
- Monday–Sunday challenge weeks use America/Los_Angeles for consistency across competitors; prior weeks can be viewed and edited, future days cannot be checked off in the interface.
- Personal weekly tracker, live leaderboard with top-three podium and remaining competitors. Equal scores share the same competition rank (1, 2, 2, 4); tied podium slots are sorted by name, then user ID. Anyone with a profile but no check-ins has 0 points.
- Firebase email/password registration, verified email, password reset, invitation gate, account settings, editable name and profile picture.
- Profile photos are center-cropped to 192×192 JPEG on the device and capped at 100 KB in Firestore. This avoids requiring Cloud Storage or a separate bucket; images are visible to invited competitors.
- A DEV-only demo includes fictional competitors and local check-ins; no demo data is sent to Firebase.

## Repository and release workflow

Use two separate repositories under Jwhitty27:

| Repo | Branch | Use |
|---|---|---|
| Workout-Challenge | main | Production / stable GitHub Pages deployment |
| Workout-Challenge | features | Feature work and review |
| Workout-Challenge-Dev | main | Development / test deployment |

Copy the tested feature commit to DEV for validation, then open a PR from features to production main and merge after acceptance. Manual synchronization initially (like Billable's original workflow); no automatic token or broad write permission is required. GitHub Actions runs dependency-free syntax checks and unit tests on main/features and PRs. Do not merge untested features into production.

DEV and production are independently initialized repositories. For the initial workflow, synchronize a complete source snapshot from production `features` to DEV `main`, excluding Git metadata and preserving the separate Firebase environment selection. Review the resulting DEV commit and run the checks. Open a PR from production `features` to production `main` only after DEV acceptance. If the repositories are later configured with shared Git history, a fast-forward push may be possible; never force-push to reconcile independent roots.

## Firebase setup (required before live use)

Create **two new Firebase projects**, one for production and one for DEV. Do not reuse the Billable projects; challenge records and accounts are separate. For each project:

1. Add a Firebase web app. Copy its Firebase **web app configuration** object into the corresponding production/development property in `firebase-config.js`. Do not commit service-account keys, passwords, admin credentials or tokens.
2. Authentication → Sign-in method: enable Email/Password.
3. Authentication → Settings → Authorized domains: add `jwhitty27.github.io`; add localhost for DEV if needed.
4. Create Cloud Firestore in production mode. Publish the supplied `firestore.rules` under Rules (not open test-mode rules).
5. In Firestore's data tab, create collection `invites`. For each approved friend, create a document whose ID exactly matches the verified Firebase Auth email (normally lowercase). Add field `approved: true`. Access depends on the document's existence, which only the project administrator can create/delete through the console. Do not publish the invite list or friend emails in GitHub. No app client can create invites.
6. Test DEV with at least two verified test accounts: registration, email verification, invitation rejection, sign-in, settings, photo upload, read/write own check-ins, score updates between devices, ties and week rollover. Then test cross-account access denial with the rules emulator/console before enabling production.
7. Revoke access by deleting the invite document in the Firebase console. Existing scoreboard/profile records remain until an administrator removes or archives them; the revoked user loses authorization. Use separate test and production invitation lists.

The app blocks unknown hosts and refuses identical production and development project IDs. Firebase Auth accounts do not sync between separate Firebase projects. The DEV web configuration is registered; production is intentionally null until a separate project is supplied. Firebase console setup and invitations must be completed before live sign-in.

### Firestore schema

- `invites/{email}`: administrator-maintained membership; only that verified email can get its own invite, no client list/writes.
- `profiles/{uid}`: display name and optional compressed avatar. Invited, verified users may read shared profiles; only owner may write.
- `weeks/{Monday YYYY-MM-DD}/entries/{uid}`: private 28-boolean check-in list (day-major order; four goals per day). Owner only.
- `weeks/{Monday YYYY-MM-DD}/scores/{uid}`: shared integer 0–28. Owner may write only when private entries and score match in the same transaction. All invited verified users can read weekly scores.

Rules validate fields and types, enforce invited verified accounts and owner-only changes to records, and compare the score against the entry using getAfter. No public reads. Users self-report habits; the app is not a proof-of-activity system. Date syntax is validated in rules, but the UI enforces Monday keys and prohibits future check-ins; neither is a server-side anti-cheat guarantee. Week and profile listeners are live, and check-in writes use transactions to avoid overwriting other checkbox updates from another device. Network is required; a failed transaction is shown to the user and must be retried. No persistent Firestore cache is configured.

## GitHub Pages

For each repository, enable Settings → Pages → Deploy from a branch → main → /(root). Public repos can use Pages on GitHub Free; private repo Pages eligibility depends on plan. The app uses separate environment detection based on the exact Pages host and repo path:
- Production: https://jwhitty27.github.io/Workout-Challenge/
- DEV: https://jwhitty27.github.io/Workout-Challenge-Dev/

The URLs above are intended deployment destinations, not confirmation that Pages has been enabled. In local testing use `python3 -m http.server 8000` then open `http://localhost:8000/`. When no DEV Firebase config exists, select Try demo. You can add the Pages app to a phone home screen; standalone metadata is included, but offline operation is not supported.

## Verification

```bash
npm run check
npm test
```

Unit tests cover checkbox scoring and validation, Monday–Sunday boundaries, Pacific daylight saving and cross-year date handling, rankings and ties, invalid scores, environment selection. Firebase live authentication, Firestore rules compilation/emulator tests, multi-device sync and GitHub Pages deployment require configured projects and hosting; those are not established by local unit tests.
