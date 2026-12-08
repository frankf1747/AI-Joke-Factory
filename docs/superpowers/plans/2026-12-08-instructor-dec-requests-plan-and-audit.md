# Instructor requests of 2 Dec 2026: implementation plan and audit plan

Source: Charles's email "Final requests for AI joke factory" (2 Dec 2026), plus the Marketing notes the
user pasted (the same text as the email's Marketing section). User decisions: **six** dimensions, and
**keep** the decision-clock pop-ups.

**Update 8 Dec 2026.** After the email, the professor asked for **Humor Style** as the sixth dimension
instead of Timeliness. The backend developer merged that into `main` in both repos on 7 Dec (frontend
214c981, backend 55275d0, with its own migration 0011) and it is live. The user chose to follow it. The
Timeliness work was dropped and the Marketing and feedback work was moved onto `main`; this document
describes that version.

This document has two parts:

- **Part A** is the plan that should have been written before any code: what to change, in what order,
  and how each step is proven.
- **Part B** audits what was actually built against Part A, request by request, and lists what is
  still unproven or was missed.

Repos and branches:

| Repo | Branch | State |
| --- | --- | --- |
| Frontend (AI-Joke-Factory) | `feat/marketing-simplify` (from `main`) | d4e7ea2: Marketing desk and feedback card; not merged |
| Backend (jokefactory_be) | `feat/marketing-feedback-all-jokes` (from `main`) | 61fc075: feedback lists every joke with sales and levels; no migration; not merged |
| Superseded | `feat/six-dims-marketing-simplify`, `feat/six-dims-marketing-feedback` | Timeliness version; keep for reference, do not merge |

---

## Part 0. Every request, and who owns it

| # | Request (email wording, shortened) | Owner |
| --- | --- | --- |
| G1 | Marketing did not see the tutorial when they logged in | us |
| G2 | Six dimensions: length, topic, complexity (drop "very simple"), wordplay (none, medium, heavy), timeliness, title fit. **Superseded:** Humor Style replaces Timeliness | backend developer, done on `main` |
| G3 | Adjust the default threshold (4 on the 6-point scale) | backend developer, done on `main` |
| G4 | Optional: balloon and sound when a joke sells | backend developer, done |
| I1–I7 | Instructor: leaderboard columns, fees to costs, factual chart labels, WIP chart, drop a chart, discards chart, never-sold heading | backend developer, done |
| S1–S5 | Setup defaults: $0.50 release cost only; 2 customers/min/team, $5 budget; $20 starting balance; uncertainty 0, threshold 4; random profile with Round 2 constraints | backend developer, done; threshold and random profile touched by G2/G3 |
| J1 | Joke Maker: remove "lost its buyer" | backend developer, done |
| M1 | Remove "nudge joke maker" and "nothing else waiting" | us |
| M2 | No written note from Marketing to the Joke Maker | us |
| M3 | Remove the "Next step" text | us |
| M4 | Remove the batch waiting timer | us |
| M5 | Show the waiting queue as small numbered rectangles left of the current batch, not clickable | us |
| M6 | Remove the "all text split" box | us |
| M7 | Title only, no topic picker | backend developer, done; we must not reintroduce it |
| M8 | Splitter text always starts from the top | us |
| F1 | Drop the pop-out | us |
| F2 | Show how many times each joke sold, top right | us + backend |
| F3 | Six level boxes per sold joke, light green with thumbs up or dark red with thumbs down, sold jokes only | us + backend |
| F4 | Hover on the feedback shows each attribute's definition and levels | us |
| F5 | Hover on a joke title shows the full joke | us |
| F6 | Scroll to see feedback on every released joke | us + backend |
| F7 | "What customers judge": labels only, definitions on hover | us |
| A1 | AI customer infers topic, possibly several | backend developer, done; we re-check |
| A2 | Title fit judged independently of the customer's preference | check |
| A3 | Can the AI customer judge timeliness (a story from yesterday)? | moot: Timeliness is not a criterion |
| A4 | Several jokes released as one never sell | backend developer, done; we re-check |

---

## Part A. Implementation plan (what should have come first)

### A0. Ground every change before coding

0. Fetch both repos and read what landed on `main` since the last session; teammates and other
   sessions may already have changed the same area.
1. Read the email in full and map each request to a component and an API field (table above). Rule
   from earlier work: every value on screen needs a real backend field, so check the handlers first.
2. Confirm the decisions that change scope with the user before coding:
   - five or six dimensions (user: six);
   - "nudge joke maker" means the Next step line's "Nudge your Joke Maker" sentence, not the
     decision-clock pop-ups (user: keep the pop-ups);
   - "how many times sold" means every sale this round, returns included (matches `total_sales`);
   - unsold jokes get no level boxes (email says so);
   - "you already removed the autoplay" means steps no longer auto-advance (commit 6685608), so the
     tutorial may still **open** by itself on first visit.
3. Write down what each removal leaves behind (state, tests, tour steps, docs) before deleting.

### A1. Backend: rubric back to six dimensions (done on `main` by the backend developer)

- Enums, `scoring/dimensions.go`, fit math (0 to 6), `DefaultBuyThreshold = 4`; Humor Style is
  categorical with eight styles, default ideal Observational.
- Classifier prompt describes each style in one line. Two topics per joke and `joke_count` stay.
- Shared fixtures and trait corpus regenerated, byte-identical in both repos.
- Migration 0011 (Humor Style): rounds not yet ended get an Observational ideal and threshold 4.
- **Our part:** first check `origin/main` in both repos before writing a rubric change. Skipping that
  check is how the Timeliness version got built in parallel with this one.

### A2. Backend: feedback endpoint for the new card

- `GET .../feedback` lists every published joke of the team, newest first (no `feedback_joke_count`
  cap).
- Add `sold_count` from the append-only `purchase_events` log (delta +1), so a sale that was later
  swapped away still counts.
- Add `dimensions` (six entries: dimension, level, landed) only when `sold_count > 0`.
- Keep `good_dimensions`, `improve_dimensions`, `improve_hints` for the bot players.
- **Proof:** integration tests for: sold and held; sold then returned (was_bought false, sold 1, six
  levels); never sold (no levels); memstore parity.

### A3. Frontend: contract and rubric

- `types/api.ts`: `sold_count?`, `dimensions?` (optional for older backends).
- `config/dimensions.ts` mirrors the backend; `config/dimensionGuide.ts` holds the definition and
  level glosses shown on hover (taken from the backend prompt, not invented).
- `services/mockApi.ts` returns the same shape, so local play and the tour match production.
- **Proof:** typecheck; mapping tests in `views/feedback.test.ts`.

### A4. Frontend: Marketing desk simplification (M1–M8)

- Remove the Next step line and its Marketing logic (M1, M3), the note box and its plumbing through
  `publishBatch` (M2), the timer in the batch bar (M4), the "all text split" box (M6).
- Add `BatchQueue`: submitted batches other than the desk's, oldest first, drawn left of the desk;
  not interactive; empty dashed slot so the layout does not jump (M5).
- Splitter: reset its scroll to the top when a batch arrives (it remounts per batch id), and scroll the
  page so the splitter's top is visible (M8).
- Keep the decision-clock pop-ups (user decision).
- Remove what only the note fed: the note card on the Joke Maker's Value stream.
- **Proof:** unit and render tests; browser walkthrough of a full batch.

### A5. Frontend: customer feedback card (F1–F7)

- Delete the pop-out and the old feedback matrix (F1).
- One row per released joke, newest first, list scrolls (F6); sold count top right (F2).
- Six boxes for sold jokes: level text, green and thumbs up or dark red and thumbs down on the right
  (F3). Colours as tokens with readable contrast.
- Hover (and keyboard focus) on a box or label shows the definition and levels (F4, F7); hover on the
  title shows the joke text (F5).
- Keep the "several jokes in one never sell" warning (A4).
- **Proof:** render tests; browser hover check; contrast check.

### A6. Tutorial (G1) and tour scripts

- First visit opens the tour for every student role, round running or not; steps wait for Next.
- Rewrite the Marketing and Joke Maker tour steps that pointed at removed things (note, Next step,
  pop-out, "2 more waiting") so they point at the queue and the new card.
- **Proof:** tour tests; browser run of both tours, as a fresh browser and as a mid-round login.

### A7. Ripple through everything else that reads the same data

- Joke Maker screen: nothing reads the note any more.
- Instructor: Setup profile editor and random profile include Humor Style; ideal example prompt
  covers it; watch mode shows the new Marketing screen read-only.
- Bot players: still read good/improve; they still send a note through the API (hidden from humans).
- End-to-end harness and pilot scripts: expect every published joke, check sold-joke levels.
- Docs: README and the instructor guide (`docs/lean-market-mode.md`).

### A8. Verify before asking to ship

1. Unit and render tests, typecheck, backend `make verify` and integration tests.
2. Browser walkthrough with screenshots: Marketing (queue, splitter, release, feedback hover, tour),
   Joke Maker, Instructor Setup and watch mode.
3. Local bot class at six dimensions and threshold 4: jokes sell, feedback fills, no errors in logs.
4. Real-model probe for topics, Humor Style and Title Fit (run by the user; needs the Azure key).

### A9. Release (needs the user's go-ahead)

No migration (the feedback change only reads existing tables). Deploy the backend, then the frontend,
then press Reset Game if a class is about to start. Rollback: redeploy the previous images.

---

## Part B. Audit of what was built

Status key: **Code** = checked by reading the code; **Test** = covered by a passing automated test;
**Browser** = seen working in the app; **Open** = not yet proven.

### B1. Request by request

| # | What was built | Where | Status | Audit step still to do |
| --- | --- | --- | --- | --- |
| G1 | First visit always opens the tour; mid-round the skip reads "Round started. Go to the game." | `services/tour/seen.ts` `launchMode`; `components.tsx` | Code, Test | Browser: fresh browser as Marketing mid-round. Confirm with the user that opening the tour by itself is fine given "you already removed the autoplay". |
| G2 | Six dimensions with Humor Style (backend developer, on `main`); our hover guide gives each of the eight styles a one-line gloss taken from the classifier prompt | `config/dimensions.ts`, `config/dimensionGuide.ts`; backend `llm/prompt.go` | Code, Test | Browser: Setup shows all five ideal dropdowns; the Humor Style hover (eight levels) fits on screen. |
| G3 | Default threshold 4 in both repos and the mock (on `main`) | `services/leanMode.ts`, backend `defaults.go` | Code, Test | None for us; local DB migrated to the Humor Style 0011 and integration tests pass. |
| G4 | Balloon on both student screens | `components/SaleCelebration.tsx`, used by both views | Code | Browser: balloon still shows on Marketing after the layout change. |
| S5 | Random profile and Round 2 rules loop over `IDEAL_DIMENSIONS`, so Humor Style is included automatically | `services/randomProfile.ts` | Code, Test | None. |
| M1 | "Nudge your Joke Maker" sentence and "nothing else waiting" gone with the Marketing Next step | `services/nextStep.ts` | Code, Test | None. |
| M2 | Note box, note state and note in the publish body removed; Joke Maker note card removed | `views/QualityControl.tsx`, `context.tsx`, `ValueStream.tsx` | Code, Test | Known: bot players still send notes through the API (nobody sees them). |
| M3 | Marketing Next step line removed (Joke Maker keeps its own) | `views/QualityControl.tsx` | Code, Test | None. |
| M4 | Timer removed from the batch bar | `components/marketing/DeskBar.tsx` | Code, Test | None. |
| M5 | `BatchQueue` left of the desk on wide screens, above it on narrow ones; not clickable; "+N" past 8 | `components/marketing/BatchQueue.tsx` | Code, Test | Browser: 0, 1, 3 and 9 waiting; narrow width. |
| M6 | Text box and "Still to split" label hidden once everything is cut | `components/marketing/BatchSplitter.tsx` | Code, Test | Browser. |
| M7 | No topic field anywhere on the desk | `components/marketing/JokePick.tsx` | Code | None. |
| M8 | Splitter remounts per batch id, sets `scrollTop = 0`, and scrolls the page to it on mount | `BatchSplitter.tsx`, `QualityControl.tsx` (`key`) | Code | Browser: long batch, page scrolled down, next batch arrives. Also check the remaining text after a cut starts at its top. |
| F1 | Pop-out, matrix and their tests deleted | `components/PopOutPanel.tsx` (deleted) | Code | None. |
| F2 | "Not sold yet" / "Sold once" / "Sold N times" top right of each row; counts returns too | `CustomerFeedbackCard.tsx` `soldText`; backend `stats_repo.go` | Code, Test | Confirm with the user that a sale later swapped away still counts. |
| F3 | Six boxes for sold jokes only; light green `#d9eedf` with thumbs up, dark red `#9b2c22` with white text and thumbs down, icon on the right | `CustomerFeedbackCard.tsx` `LevelBox`, `index.css` | Code, Test | Browser screenshot; contrast check on both colours. |
| F4 | Hover or focus on a box shows the definition, every level, and the joke's level | `GuideTip`, `components/HoverTip.tsx` | Code, Test | Browser: hover and keyboard. **Open: touch screens** (no hover; the tip opens on focus only). |
| F5 | Hover on the title shows the joke text, from the team's batches | `FeedbackItem`, `views/feedback.ts` `jokeTextsOf` | Code, Test | Browser: a joke from an older batch still shows its text. |
| F6 | Every released joke, newest first, list scrolls at 560 px | `CustomerFeedbackCard.tsx`; backend feedback | Code, Test | Browser with 20+ jokes. |
| F7 | Label chips only, definition and levels on hover | `WhatCustomersJudge` | Code, Test | Browser. |
| A1 | Up to two topics per joke | backend `prompt.go` | Code, Test | Real-model probe. |
| A2 | Title Fit has no ideal; it is graded on title and text alone | `config/dimensions.ts` (no `hasIdeal`) | Code | Real-model probe. |
| A3 | Timeliness dropped by the professor's later request, so nothing to judge | n/a | n/a | Tell Charles in the reply that Timeliness is out, as he asked. |
| A4 | `joke_count > 1` scores 0; the card warns | backend scoring; `FeedbackItem` | Code, Test | None. |

### B2. Audits across all the changes

1. **Nothing removed is still referenced.** Search both repos for the removed strings and modules
   (note, pop-out, feedbackSummary, NextStepLive, "more waiting"). Done for code: no hits outside
   history. Typecheck clean.
2. **The tour matches the screens.** Each tour step's `data-tour` target exists on the real view;
   tour tests cover it. Still to do: watch both tours in the browser.
3. **Watch mode.** The instructor's read-only view of a bot's Marketing seat shows the queue and new
   card with no writes, no pop-ups and no tour. Browser check still to do.
4. **Mock and real backend agree.** `mockApi.getTeamFeedback` returns `sold_count`, levels for sold
   jokes only, newest first. Covered by tests.
5. **Old backend, new frontend.** `sold_count` and `dimensions` are optional; the card falls back to
   `was_bought` and shows no boxes. Covered by tests. Matters only for the minutes between the two
   deploys.
6. **Bots.** Bot players read good/improve, which the backend still sends. Run a local bot class to
   prove they still play and sell at threshold 4.
7. **End-to-end harness.** Updated to expect every published joke and check sold-joke levels. Not run
   yet (needs a live backend).
8. **Performance.** The feedback list now returns every joke instead of 3, and each poll counts
   `purchase_events` per joke. Check the response time on a 12-team bot class.
9. **Docs.** **Gap found while writing this plan:** `docs/lean-market-mode.md` (the instructor guide)
   still describes the Marketing Next step line (line 213), the pop-out (line 227) and
   `feedback_joke_count` capping feedback (line 334). Needs an update before merge.

### B3. What is still open, in order

1. Fix the instructor guide (B2.9).
2. Browser walkthrough with screenshots (G1, G4, M5, M6, M8, F3–F7, watch mode).
3. Local bot class at six dimensions (Humor Style) and threshold 4, with feedback response times.
4. Real-model probe for topics, Humor Style and Title Fit (user runs it).
5. Decisions for the user: tutorial opening by itself (G1); returned sales counting as sold (F2);
   hover on touch screens (F4); bots still sending hidden notes.
6. Go-ahead for backend deploy, frontend merge and Reset Game (no migration needed).
