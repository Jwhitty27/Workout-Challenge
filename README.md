# Workout Challenge — v0.4.6

Friends' fitness challenge tracking 10,000 steps, a 40-minute workout, following your own diet, at least seven hours of sleep, and meeting your personal water goal. One point per completed checkbox, 5 per day, maximum 35 per week.

## Foundation

- Static responsive HTML/CSS/JavaScript, like Billable. No bundler or runtime server.
- Monday–Sunday challenge weeks use America/Los_Angeles for consistency across competitors; prior weeks can be viewed and edited, future days cannot be checked off in the interface.
- Daily check-in with date arrows and seven-day selector, weekly scores and a weekly leaderboard with top-three podium and all-time leaderboard with 2027 challenge point totals. Equal scores share the same competition rank (1, 2, 2, 4); tied podium slots are sorted by name, then user ID. Anyone with a profile but no check-ins has 0 points.
- Firebase email/password registration, verified email, password reset, shared invitation code, organizer controls, editable name and profile picture.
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
5. Bootstrap the first organizer once: in Firestore Data, create collection `admins` and a document whose ID exactly matches the verified Firebase Auth email (normally lowercase), with Boolean field `approved: true`. Organizers cannot be granted through the client; only the Firebase project administrator can create or revoke these records. Do not commit email addresses or real invitation codes to GitHub.
6. Sign in to the app using that verified email, open Settings → Organizer, then select Generate invitation code. Share the generated 24-character code and app URL with friends. Friends create an account, verify email and enter the code once. Membership is persistent; code rotation invalidates the old code for new joins, not existing members. The shared code can be forwarded, so rotate it if it is leaked. Codes are randomly generated with 120 bits of entropy.
7. From Settings → Organizer, suspend or restore a competitor. Suspended accounts lose challenge access and disappear from the displayed leaderboards; scores and profiles remain stored. Suspension is retained as a membership record rather than deleting it so the same account cannot rejoin with a valid code.
8. Test DEV with at least two verified test accounts: organizer bootstrap, code creation, wrong-code rejection, correct-code enrollment, code rotation, access suspension/restoration, photo upload, own check-ins, cross-account denial and weekly scores across devices. Publish the updated Firestore rules before testing this app version. Do not send real friend invitations before the DEV tests have passed.

The app blocks unknown hosts and refuses identical production and development project IDs. Firebase Auth accounts do not sync between separate Firebase projects. The production and DEV web configurations use distinct registered Firebase projects. The production site connects only to its own project; DEV connects only to the development project. Firebase console setup and organizer bootstrap must be completed before live enrollment.

### Firestore schema

- `admins/{email}`: console-managed organizer grant; Boolean approved must be true. The verified owner may read their own grant, clients cannot write it.
- `challenge/config`: current shared invitation code; organizer-only read/write. Never expose this document to unverified or ordinary users.
- `members/{uid}`: verified email, active status and code used at enrollment (empty for legacy/bootstrap). Own-member get and organizer list/get only; other competitors cannot access email or membership records. Codes are submitted to rules for server-enforced admission. The stored code is private to the member who submitted it and organizers; rotating invalidates that code for future enrollments.
- `invites/{email}`: legacy allowlist; an existing invited verified account automatically creates an active membership on next sign-in, preserving any old records. Once a membership exists, a legacy invite cannot bypass suspension. Keep legacy docs until migration is complete; do not create new email invites for this workflow.
- `profiles/{uid}`: display name and optional compressed avatar plus an optional active flag (legacy profiles without the flag are treated as active). Verified active members may read profiles. Owners can edit only their display name and avatar. Organizer suspension/restoration updates membership and profile visibility atomically.
- `weeks/{Monday YYYY-MM-DD}/entries/{uid}`: private 35-boolean check-in list (day-major order; five goals per day). Owner only. Prior 28-boolean documents remain readable and are upgraded in memory, then written as 35 Booleans on the first edit without moving or losing previous goals.
- `weeks/{Monday YYYY-MM-DD}/scores/{uid}`: shared integer 0–35. Existing 0–28 scores remain valid. Owner may write only when private entries and score match in the same transaction. All invited verified active members can read weekly scores. A read-only collection-group query over score documents supplies lifetime totals; it does not read private check-ins.

Rules validate fields and types, require verified active memberships, enforce code admission and organizer-only membership state changes, retain owner-only changes to check-in records, and compare the score against the entry using getAfter. No public reads. The all-time collection-group query is reserved for shared score totals and permitted only to verified active members. Suspended profiles and historical scores are retained and hidden by the app (not erased); active members with direct database access can still read shared historical scores and profiles. Users self-report habits; the app is not a proof-of-activity system. Date syntax is validated in rules, but the UI enforces Monday keys and prohibits future check-ins; neither is a server-side anti-cheat guarantee. Week and profile listeners are live, and check-in writes use transactions to avoid overwriting other checkbox updates from another device. Network is required; a failed transaction is shown to the user and must be retried. No persistent Firestore cache is configured.

## GitHub Pages

For each repository, enable Settings → Pages → Deploy from a branch → main → /(root). Public repos can use Pages on GitHub Free; private repo Pages eligibility depends on plan. The app uses separate environment detection based on the exact Pages host and repo path:
- Production: https://jwhitty27.github.io/Workout-Challenge/
- DEV: https://jwhitty27.github.io/Workout-Challenge-Dev/

The URLs above are intended deployment destinations, not confirmation that Pages has been enabled. In local testing use `python3 -m http.server 8000` then open `http://localhost:8000/`. The DEV-only appearance preview is available via ?preview=1 and skips Firebase initialization entirely; it uses fictional competitors and separate local demo data. Production ignores this query. When no DEV Firebase config exists, select Try demo. You can add the Pages app to a phone home screen; standalone metadata is included, but offline operation is not supported.

## Verification

```bash
npm run check
npm test
```

Unit tests cover checkbox scoring and validation, Monday–Sunday boundaries, Pacific daylight saving and cross-year date handling, rankings and ties, invalid scores, environment selection, code generation and normalization, suspended profile filtering, and daily date/index selection across week boundaries, lossless legacy migration, all-time score aggregation, and an entire 365-day year. Firebase live authentication, Firestore rules compilation/emulator tests, multi-device sync and GitHub Pages deployment require configured projects and hosting; those are not established by local unit tests.


### Required DEV security acceptance checks (after rules publication)

1. A verified account without membership cannot read profiles/scores, list members or read the current code. An unverified account cannot join even with the correct code.
2. Verified account + wrong or rotated code cannot create membership. Correct code can create only its own active membership, with its own verified email; no role or organizer metadata can be added.
3. Ordinary member cannot write organizer config, list other member records, modify another member, change its own active flag or create an organizer grant.
4. Organizer can generate/rotate code, list members and atomically suspend or restore another member. Suspended account cannot read or write challenge data or use the code to recreate membership. Restore preserves previous records.
5. Other members cannot read another member's private check-ins or change their profile/score. Scores must equal check-in points; malformed/oversized avatars rejected.
6. Existing legacy invite account automatically migrates; an already suspended legacy member cannot reactivate itself.
7. Test code copy, mobile settings, leaderboard hiding and restoration, multi-device refresh and sign-out.

These checks must be run against published DEV rules or the Firestore emulator. Local unit tests do not compile or exercise Firebase Security Rules.


## v0.4.0 appearance refresh

Dark athletic design with high-contrast lime accents, mobile-first single-day check-ins, date arrows across week boundaries, tappable seven-day strip, weekly progress card, and ranked podium. Tabs retain distinct date navigation: daily arrows on Check-in and weekly arrows on Leaderboard. Future days can be viewed up to the end of the current week, but cannot be checked off. The active day starts on today and advances on a date rollover when the previous day was selected. Data schema, security rules, login, invitations, sync and points calculations are unchanged.


## v0.4.0 Water goal and all-time leaderboard

Water is the fifth goal each day ("Meet your water goal"); check-ins earn up to 5 points daily and 35 weekly. The weekly standings default to the current Pacific-time Monday–Sunday week on tab entry, regardless of the selected check-in date. Use the leaderboard’s own arrows to browse other weeks. The all-time standings sum every weekly score ever entered, irrespective of week selection or calendar year, with an illustrative full-year maximum of 1,825 for 365 completed days. There is no automatic annual reset. User-defined water target only; the app does not prescribe intake.

**Publish the v0.4.0 Firestore rules before logging new goals.** Old 28-Boolean check-in records are mapped to five goals/day by inserting an unchecked Water goal for each date; their existing scores are preserved. A transaction expands an old record when first edited, and server rules require 35-Boolean writes and matching scores. Cached older app versions cannot overwrite new 35-Boolean records with 28-Boolean writes. All-time totals use the existing week scores rather than an independently editable counter. The group listener starts on first leaderboard visit; it reads only shared score totals, not private daily goals. No account data, organizer settings or invite codes are migrated. The all-time scores reserve the collection ID `scores` for this purpose. A small group typically has about 53 weekly score documents per active competitor per year.

Acceptance checks: after publishing, verify an existing score stays the same, Water increases both the selected-week and all-time totals by one point, unchecking reduces both, editing prior weeks leaves the current weekly leaderboard unchanged while updating the cumulative total, and leaderboard week navigation does not change the check-in date, and the two rankings exclude suspended accounts. If the all-time query returns an index error, follow Firebase's error link to create the required index; no composite filter/order is used. Live authenticated tests and rules compilation require the configured DEV Firebase project.

## v0.4.1 Current-week standings

Opening the Leaderboard tab defaults to the current Monday–Sunday week (Pacific time), regardless of the selected check-in date. Its arrows and This week button can browse or return from previous standings. The Check-in tab keeps its selected historical date, entry, and selected-week summary. The weekly leaderboard has an independent score subscription, refreshed at week rollover when it was showing the current week. All-time standings are unchanged. No Firestore rule or configuration updates are required.

## v0.4.2 App icon

The five-color progress-ring icon is used for the site header, browser favicon, iPhone Home Screen (180×180 PNG via `apple-touch-icon`) and web app manifest (192×192 and 512×512 PNG). Icon filenames are versioned so a new installation uses the new assets. If an existing iPhone Home Screen shortcut retains its earlier icon, remove that shortcut and add the website again from Safari. No Firebase changes required.

## v0.4.3 Viewport check-in layout

The Check-in screen is locked to the dynamic viewport with safe-area padding, compact sizing for shorter screens, and no page-level scrolling or overscroll. An overflow fallback within the tracker keeps all controls reachable on exceptional viewport or accessibility sizes. The Leaderboard, authentication and Settings remain scrollable when their contents require it. No data model, icon file or security rule changes.

## v0.4.4 First-name display

Competitor-facing labels (greeting, podium, weekly standings and all-time standings) show the first name only, with a last initial if two or more active competitors have the same first name (case-insensitive). The organizer list uses the same rule across all listed profiles, including suspended profiles. The final token of the stored full name is used for the last initial; a single-word name cannot supply a last initial. Identical first names and last initials remain identical labels, with profile photos and existing account identifiers distinguishing accounts. Labels are recalculated from the live profile roster, regardless of points or selected week. Full names remain editable in Settings; underlying profile data, ranking order, Firebase Security Rules and existing scores are unchanged. The DEV demo has two fictional competitors named Alex to illustrate the distinction.

## v0.4.5 2027 challenge date limits

**Publish the updated Firestore rules in the matching Firebase project before testing live boundary-week check-ins.** DEV uses its own Firebase project; wait for DEV acceptance before deploying the production app and production rules together. The DEV demo (?preview=1) does not require Firebase.

The challenge runs January 1–December 31, 2027 (Pacific time). The check-in arrows and seven-day strip cannot select dates outside 2027. Future dates within the current challenge week remain viewable but may not be checked off. Leaderboard week navigation clamps to 53 Monday-based weeks intersecting the challenge. The launch week (Jan 1–3) caps at 15 points; the last week (Dec 27–31) caps at 25 points. All other weeks cap at 35; annual maximum is 1,825. All-time totals are for 2027 only.

Existing data is **not deleted**. Whole weeks outside 2027 are excluded from rankings and cannot be modified under the new rules. The private entry retains the full 35-Boolean array, including any saved out-of-year checkboxes in the two boundary weeks. Frozen adjacent-year checkboxes cannot be modified (a legacy 28-Boolean entry can be losslessly upgraded). Boundary-week score documents require `{points: eligibleTotal, season: 2027}`; interior weeks retain `{points}`. The new rules enforce exact allowed week keys, boundary-day immutability, eligible score caps, and atomic agreement with private entries. Existing untagged boundary-week totals are intentionally excluded until the owner signs in on the new version and reconciles their own entry; no other participant or organizer reads private check-ins. An existing first-week record with Jan 1 check-ins is preserved and its 2027-only points recalculated. Old cached clients cannot submit boundary-week writes under the new rules. No invite, member, profile, or Firebase configuration changes.

Acceptance: confirm Dec 28–31, 2026 are disabled in the first strip, Previous day on Jan 1 and Previous week on the first board are disabled, Jan 1 goals can be checked and unchecked, the first-week maximum is 15, both boards adjust by one per goal, and previously entered 2026 points are not counted. Test the final week, owner-only boundary backfill, and invalid writes against published rules or the Firestore emulator. Unit tests do not compile or exercise Firebase Security Rules.

## v0.4.6 Personal daily goals

Each signed-in competitor can customize their own targets in Settings → Daily goals: steps, workout minutes, a short free-text diet description, sleep hours, and optional water intake in US fluid ounces. Existing and new accounts inherit the prior 10,000-step, 40-minute, personal diet, seven-hour and self-defined water targets until saved; no universal water amount is prescribed. A separate Save goals button persists the settings, and Reset defaults fills the original targets for review before saving. The check-in screen displays the saved targets, including when browsing historical days; changing a target does not retroactively alter checked goals, private weekly records, or any scores. All five goal categories and point caps remain unchanged.

Personal settings are stored in `goalSettings/{uid}`, a separate owner-only document containing `steps, workoutMinutes, diet, sleepHours, waterOz` (null means a self-defined water goal). Other competitors and organizers cannot read or modify someone else's targets. The app listens for the signed-in owner's server-confirmed settings; updates sync across devices. Missing documents use defaults without writing a migration; if the settings cannot be read, the check-in screen indicates the problem and continues using available goal targets. Demo goals are saved only in local demo storage. This is an honor system, not an activity or nutrition verification system.

**Publish the v0.4.6 Firestore rules in DEV before testing personalized goals with an account.** The rule change is additive; existing score, membership, date limits and profile rules are unchanged. Production v0.4.5 continues to work if the additive rules are published before its app upgrade. Acceptance: confirm separate accounts can save different goals, the targets update and survive reload / another device, reset defaults, invalid fields are refused, no cross-account goals access, and checking a goal still adds one point to both leaderboards. Automated tests validate parsing, privacy rule structure and score invariance, not live Firestore rule execution.


## v0.4.7 Competitor profiles and opt-in goal sharing

Tap any competitor's name, avatar, podium card or ranking row on either leaderboard to open a compact profile. The modal shows their existing first-name/last-initial display, picture or initials, points for the displayed leaderboard week, 2027 all-time points, and current daily goals **only if shared**. The owner can always view their own targets. Goals load by individual document on opening the modal; cached competitor goals are not displayed, and closing the modal or ending the session stops the listener and clears displayed targets. The profile doesn't show private check-in history or emails. Existing point calculation, challenge dates and display-name logic stay unchanged.

Settings → Daily goals adds **Share my goals with competitors** (off by default). Save goals applies both the five targets and the sharing choice. Reset defaults resets targets but does not alter the sharing choice. Existing v0.4.6 five-field goal records remain private and retain saved settings. Users can revoke future access by switching off sharing and saving; this cannot erase anything previously viewed/copied by another participant.

**Publish the complete v0.4.7 Firestore rules in the production Firebase project (workout-challenge-5dc08)**; they include v0.4.6 goal settings and the new optional Boolean shareGoals. Rules allow only owner writes, owner reads, and individual reads of opted-in goals by verified active challenge members when the target is also active. No collection listing or admin override; other rules are unchanged. No migration, new indexes, Auth or Storage changes. A missing/unshared or permission-denied goal record never reveals its contents; the profile shows a private/unavailable message instead. Demo contains fictional shared and unshared profiles.

Acceptance after publishing: use two active verified accounts, save different targets, check the profile from the podium and both lists, verify opt-in shows precisely the current saved targets, switch off sharing and confirm access is withdrawn (including an open profile), test legacy/missing settings, sign-out/suspension and non-member read/write denial, and confirm all scores remain unchanged. Automated tests cover client validation, rule structure and score invariants, not deployed Firestore Security Rules.
