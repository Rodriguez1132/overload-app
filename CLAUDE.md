# CLAUDE.md — project context

## What this is
"Overload" — a single-file React workout tracker focused on progressive overload.
All UI and logic live in `src/App.jsx` (default export `App`).

## Stack & conventions
- React 18 + Vite. Charts: `recharts`. Icons: `lucide-react`.
- Styling: **Tailwind core utility classes only** (no arbitrary values like `text-[11px]`,
  no slash-opacity like `bg-zinc-900/60`). For precise sizes, translucent backgrounds, and
  custom grid templates the code uses **inline `style={{...}}`** on purpose — keep that pattern.
- Persistence goes through `window.storage` (async get/set/delete/list). In production that
  comes from `src/storage-shim.js` (localStorage). Do NOT call localStorage directly in App.jsx.
- Keys used: `wt_program`, `wt_logs`, `wt_settings`, `wt_session_feedback`, `wt_drafts`,
  `wt_custom_exercises`, `wt_feedback` (old ratings, read-only).

## Data model
- **program**: `{ name, meso, days: [ { id, name, weekday, exercises: [ { id, name, muscle,
  style, equipment, sets, repLow, repHigh, inc } ] } ] }`
  - `equipment`: one of `"Barbell" | "Dumbbell" | "Machine" | "Cable" | "Bodyweight" | "Other"`.
    Backfilled on load by `normalizeProgram` from `LIB_BY_NAME` lookup then "Other" if missing.
    Spread-first pattern: `{ ...e, style, equipment }` — never let undefined in existing data win.
  - `volumeTargets` (optional): `{ [muscle]: exerciseId }`, set in Routine → Volume targets.
    Always read it through
    `volumeTargetFor(program, muscle)`, which returns an exercise id: the choice if that exercise is
    still in `days` with that muscle, else the muscle's last exercise of the week (Mon to Sun, then
    unscheduled days), or `null`. `buildSplit` carries a choice over by id, then name, else drops it.
  - `volumeDecisions` (optional): `[{ muscle, exerciseId, change: 1|-1, status: "accepted"|"dismissed",
    weeks: [w1, w2], fromWeek, ts }]`. See Stage 2. Dropped by `buildSplit` and Reset.
- **meso**: `{ length, deload, startRIR, addSet, maxSets }`
- **logs**: `{ [exerciseId]: { [weekNumber]: { sets:[{weight,reps,assist}], rir, deload, ts }
  | { skipped:true, viaDay?, ts } } }`
  - `viaDay: true` marks a skip made by "Skip day". Skip day only marks exercises with no entry
    that week (never overwrites logged sets); "Resume day" removes only `viaDay` skips.
    "Skip this exercise" is hidden once the exercise has logged sets that week.
  - For bodyweight exercises `weight` stores the *added* weight (0 = BW only, negative = assisted).
    Total load is computed on-the-fly as `bodyweight + added`.
  - Reps are stored as total `reps` plus `assist` (assisted/forced reps). Clean reps = reps - assist.
- **settings**: `{ week, unit, bodyweight }` — `bodyweight` is a number (lbs or kg matching `unit`)
  or `null`. Backwards-compatible: loads as `null` if absent.
- **drafts** (`wt_drafts`): `{ [exerciseId]: { [week]: { rows:[{weight,repStr}], rir } } }`, raw input
  strings typed but not yet logged. Written by `ExerciseCard` on every edit, restored by `load()`,
  cleared by Log/Update or when input is back to its start state (`isUnchanged`). Never read by `suggest`, Progress or Volume. Skipping keeps the draft.
- **custom exercises** (`wt_custom_exercises`): `[{ id, name, muscle, style, equipment, sets, repLow, repHigh,
  inc }]`, the user's own list in `ExercisePicker`. Not linked to the routine: adding one copies it with a new
  id, and editing or deleting one never touches `program` or logs. If the key is missing on load it is filled
  once from the routine (`withRoutineCustoms`); `[]` means the user emptied it, so it isn't refilled.
  Compare names with `sameLift` (ignores case, spaces, hyphens, and knows `LIB_ALIASES`).
- **session feedback** (`wt_session_feedback`): `{ ["<week>:<dayId>"]: { week, dayId, day, weekday, ts,
  muscles: { [muscle]: { soreness?, pump?, joints?, workload? } } } }`, one record per training day.
  `day` / `weekday` / `ts` are set when first rated and never updated, so ratings stay readable after a
  split change (day ids change). `soreness` is about recovery from the *previous* session of that
  muscle; the other three are about the session itself.
- **old feedback** (`wt_feedback`): `{ [week]: { [muscle]: {...same ratings} } }`. Read-only, only cleared
  by Reset everything. No day was saved, and a second day in a week overwrote the first.
- **Reading ratings**: use `muscleSessions(sessionFeedback, legacyFeedback, muscle)`. It merges both keys
  into `[{ week, dayId, day, weekday, ts, legacy?, ratings }]`, newest first (week, then `ts`).
  All values are integers; absent key = unanswered (never store `undefined`).
  - `soreness`: 0=not sore, 1=healed early, 2=just right, 3=still sore.
  - `pump`: 0=low, 1=good, 2=incredible.
  - `joints`: 0=none, 1=mild, 2=moderate, 3=significant.
  - `workload`: 0=too light, 1=perfect, 2=very hard, 3=overdone.
  **Stage 1 (capture + display) — DONE.** Components:
  - `RecoveryCheck`: soreness per muscle at session start. Gated to muscles
    logged in an earlier week (any day or past routine) or on another day this week before this
    session, which starts at its first logged exercise. So a log's `ts` is its *first* log time;
    Update keeps it. Dismissible via ×; resets
    on day switch via `key={day.id}`. Skippable; never blocks logging.
  - `FinishModal` (via "Finish session" button): pump / joint feel / workload per muscle,
    at session end. Button appears once any set on the day is logged; only muscles logged that day are asked about. Muscles ordered by
    last-exercise position in the day. Saves immediately on tap. Optional; skippable.
  - Volume tab "Session feedback" card: colored pills per muscle, one line per day when
    a muscle was rated on more than one day that week. Joints=0 (no pain) is suppressed.
  See "Stage 2" section below for what's next.

## Progression engine (function `suggest`)
Double progression, range-agnostic:
- All working sets hit the top of the rep range with CLEAN reps -> add weight, reset to bottom.
- Hit the reps only with assistance -> hold load, "earn clean".
- 0 RIR (grinding) with no clean progress vs prior week -> "hold/stall"; two weeks -> suggest deload.
- Lots of reps in reserve -> push effort.
- Deload week -> ~90% load, fewer sets.
- Skipped weeks are ignored by progression (it references the last real working week).
Helpers: `epley1RM`, `predictReps` (load↔rep autocorrect), `workingWeeksDesc`, `cleanOf`.

## Per-set rep targets and fatigue (ExerciseCard)
- `fatigueDropPerSet`: derived each render from `sug.lastSets`. Takes the clean-rep counts in
  order across last week's sets and computes `(firstReps - lastReps) / (numSets - 1)`. Clamped
  to ≥ 0. Falls back to 1 rep/set when fewer than 2 sets in history.
- `goalForSet(setIdx, rowWeight)`: same load→rep logic as the old flat goal, then applies
  `Math.max(1, Math.round(set1Target - setIdx * fatigueDropPerSet))`. Set 0 gets the full
  predicted target; later sets step down by the fatigue offset.
- **Placeholder vs coloring split**: `RepInput` receives two different `goal` values depending
  on whether a rep has been entered. Empty field → `goalForSet(i, w)` (per-set hint in the
  placeholder). Logged field → `goalForSet(0, w)` (flat base target, same for all sets, matches
  the progression bar). This keeps coloring consistent with what earns a weight increase.

## Weight cascade (ExerciseCard)
- Fresh week: `build()` seeds only **row 0** with `sug.weight`; rows 1+ start as `""`. A suggested 0
  (bodyweight only) stays `""` with a "0" placeholder, so a typed weight can still fill down; it logs as 0.
- `cascadeAll(arr)`: single top-to-bottom carry-forward pass — each empty row inherits the
  last-seen filled weight, each filled row becomes the new carry value. Pure function, so
  it can be applied anywhere rows are (re)built, not just on blur.
- `cascadeWeight()`: `setRows(prev => cascadeAll(prev))`, wired to `onBlur` on the weight
  input so it fires once on the committed value, not mid-keystroke.
- Also applied at every other row-creation site so nothing needs a manual blur to propagate:
  the `useState`/`useEffect` that build fresh rows on mount and on week/exercise change,
  `addSet` right after appending the new `""` row, and `logInstead`.
- Never overwrites a weight already typed (only `""` rows are touched).

## Bodyweight exercises
- `LIB` exercises include `equipment: "Bodyweight"` where appropriate.
- `bwLabel(added)`: formats added weight as "BW", "BW+25", "BW−20 assisted".
- `flipSign(i)`: the +/− button in the weight box (phone number pads have no minus). Shown once the weight
  isn't 0. Rows directly below with the same weight and no reps switch too.
- `totalOf(added)` in ExerciseCard: `(isBW && bwSet) ? bodyweight + added : added`.
- `workingWeight(sets)`: auto-detects BW via `hasNonPositive`; includes ≤ 0 weights in the
  modal-weight calculation so BW-only (weight=0) is handled correctly.
- `refE1RM` in ExerciseCard is inlined (not `bestE1RMHistory`) so the BW offset can be added
  before `epley1RM`. `ProgressView` similarly applies a `bwOff` before charting e1RM/volume.
- `madeProgress` (stall check in `suggest`): Bodyweight exercises compare total load e1RM using the
  current bodyweight for both weeks. If bodyweight isn't set, they compare sets directly (more clean
  reps at the same added weight, or more added weight for the same clean reps).
- Bodyweight is stored in `wt_settings` and set via a number input in Routine → Units.

## Splits & exercises
- `LIB`: 67-exercise library `[name, muscle, style, equipment]` -> objects. `LIB_BY_NAME` indexes it.
- `EQUIPMENT = ["Barbell", "Dumbbell", "Machine", "Cable", "Bodyweight"]`; `equipColor(eq)` maps
  each to a hex color for badges.
- `SPLITS`: presets built via `d(name, weekday, [exerciseNames])`; names MUST exist in LIB.
  `buildSplit()` turns a preset into program days. `exFromLib` is guarded against missing names.
  Logs are keyed by exercise id, so `buildSplit` reuses the id of a logged exercise with the same
  name (`LIB_ALIASES` covers sample-routine names). Logged exercises not in the new split go to
  `program.retired` (`[{ ...exercise, day, past:true }]`, optional); `allExercises()` includes them
  so Progress and Volume still show them, and a later split can pick them back up.
- `ExercisePicker`: library plus custom exercises, filter chips, "Added" on exercises already in that day.
  Tapping one closes it, then RoutineView scrolls to the new exercise and highlights it (`added`).
  `CustomForm` creates or edits a custom exercise and offers the existing one if the name is taken.
  Equipment has no default and must be picked before saving.
- `ScratchForm` (in `SplitPicker`): 1 to 7 named, empty days, applied through `buildSplit`.
- `NumInput` / `NumField`: every number box in Routine. Saves only valid values as you type; while the text is
  empty or invalid it keeps the value from before the edit. Weight step is limited to multiples of 0.25,
  because other decimals (e.g. 2.2) give rounding noise in `suggest`.
- UI: `SplitPicker` (choose a template) and `ExercisePicker` (search/add from library) render
  inside `Modal`. RoutineView also supports day reorder (`moveDay`) and weekday assignment.

## Known issues
- **Fatigue drop can mislead with drop sets.** `fatigueDropPerSet` uses `cleanOf` across all of
  last week's sets in order; if sets were at different weights the drop figure is skewed.
  `ExerciseCard.fatigueDropPerSet`.
- **Re-adding a past lift by hand doesn't reconnect its history.** `addFromLib` / `addCustom` in
  RoutineView always create a new id; only `buildSplit` reuses ids from `program.retired`.
- **Header rep target and rep box targets can disagree.** The header shows `suggest().reps` (e.g.
  105 × 3 after a weight increase) while the boxes use `goalForSet`, which predicts reps from e1RM
  (e.g. ≈ 6).

## Stage 2 — Volume suggestions
Per muscle, suggests adding or dropping one set and waits for Accept / Dismiss. `volumeSuggestion()`.
- **Judging a week** (`judgeRatings`, all of the muscle's rated sessions, first match wins):
  1. drop: any still sore, workload overdone, or significant joint pain.
  2. hold: any moderate joint pain, incredible pump, or very hard workload.
  3. add: at least two *different* signals of not sore, low pump, workload too light.
  4. otherwise hold. Missing ratings never count.
- Pump, joints and workload are ignored if the muscle had no logged sets in that session
  (`sessionLogged`). Soreness still counts. A week with old day-less ratings, or ratings from a day no
  longer in the routine, is a hold.
- **When**: the last two trained non-deload weeks must agree and be in the current mesocycle. Never
  in a deload week, only in the newest week, and only once last week is finished for that muscle (all
  its days logged or skipped, or something logged in the new week). A decided pair of weeks can't
  trigger again, but one week can be in two pairs. An add is hidden if this week already rates as drop.
- **Accepting** appends to `program.volumeDecisions`; `exercise.sets` is never changed. `setsFor()` adds
  the block's accepted changes from `fromWeek` (next week if the target is already logged or skipped).
  A new mesocycle starts from the Routine numbers. Limits: 1 set and `meso.maxSets`. Deload counts
  still use half the Routine number. Accept and Undo also move unlogged draft rows one step toward the
  new count (`persistDecisions` / `fitRows`); a row with typed reps or its own weight is never removed.
- **Auto-add on**: accepted changes are ignored and only a drop note without Accept is shown.
- **UI**: `VolumeSuggestion` on the target's ExerciseCard and in Volume, with Undo in Volume.
  `JointWarning` shows on the muscle's cards until a newer session rates joints none or mild.

## Backup (Routine → Export / Import)
- File: `{ app: "overload", version: 2, exportedAt, program, logs, settings, sessionFeedback, oldFeedback,
  drafts, customExercises }`. `customExercises` is missing in older files: the device's list is kept and
  customs from the imported routine are added. Version 1 is the older export with only `{ program, logs }`; it still imports, clears ratings
  and drafts, and keeps the device's unit and bodyweight.
- `parseBackup(text)` checks everything and throws a user-facing message; it never changes data.
  `importData` downloads the current data, writes every key, reads them back, and restores all if one failed.
- **When you add a storage key or change a format**, update `backupNow`, `BACKUP_CHECKS` and `importData`,
  and raise `BACKUP_VERSION` if older app versions couldn't read the file.

## Good next tasks / ideas
- Cross-device sync (replace storage-shim with a backend; keep the same window.storage API).
- Per-set RIR (currently one RIR per exercise per session).
- Rest timer; 1RM test mode.

## iOS / App Store
- This is a PWA (manifest + `public/sw.js` + apple-touch-icon/meta in index.html). Add to Home Screen on iOS gives a full-screen app, free.
- **Offline and updates**: `offlineFiles()` in vite.config.js writes the file list and version into the built
  `sw.js`, which saves the whole app at once. `main.jsx` checks for a new version on every open or return and
  reloads into it if nothing was touched since, else on the next return; never while a `role="dialog"` is
  open. Only the app's own files are cached. Development has no service worker (main.jsx removes it).
- **Paths are relative** (`base: "./"`, manifest, sw) so the app works in a folder. Don't add `/...` URLs.
- **Phone layout**: header, main and Modal use `env(safe-area-inset-*)`. On touch screens `index.css` makes
  every field 16px (iOS zooms in below that). `RepInput` uses the number pad plus a "/" button.
- **Saving files**: `saveJSON` uses the share sheet on touch devices and a download elsewhere. It returns
  false on cancel, and Import then stops.
- A home-screen app keeps its own data, separate from Safari and from other addresses. Move data with
  Export / Import.
- App Store path is Capacitor (config + deps + `ios:*` scripts present). Requires a Mac + Xcode + Apple Developer ($99/yr) + review. No UI rewrite — it loads the built web app.
- Storage swap for native durability (keep the same window.storage interface):
  In `src/storage-shim.js`, when running under Capacitor (`window.Capacitor?.isNativePlatform?.()`),
  back get/set/delete/list with `@capacitor/preferences` (`Preferences.get/set/remove/keys`) instead of
  localStorage. Fall back to localStorage on web so the PWA still works. Do NOT call Capacitor APIs in App.jsx.

## Backend / data layer
- All persistence is behind `window.storage` (get/set/delete/list) defined in `src/storage-shim.js`.
  NEVER call localStorage/fetch directly from App.jsx — go through window.storage.
- Two modes, chosen by `VITE_API_URL`:
  - empty -> localStorage only (default, offline, single device).
  - set   -> talks to `server/` REST API (key/value over MongoDB) AND mirrors to localStorage as
    an offline cache (write-through on set; cache fallback on get/list when the network fails).
- Backend (`server/server.js`): Express + Mongoose. Model `KV { user, key, value, timestamps }`,
  unique index (user, key). Routes: GET/PUT/DELETE `/api/kv/:key`, GET `/api/kv?prefix=`, GET `/api/health`.
  Per-user via `x-user-id` header; optional `API_KEY` shared secret via `x-api-key`.
- The app stores JSON blobs under keys `wt_program`, `wt_logs`, `wt_settings`. To model data
  relationally later, parse those server-side — but the key/value seam is enough for personal use.
- Env: frontend `.env` (VITE_API_URL, VITE_USER_ID, VITE_API_KEY); backend `server/.env`
  (MONGODB_URI, PORT, API_KEY). Restart dev servers after editing env files.
