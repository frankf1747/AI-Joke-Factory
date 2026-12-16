# Class feedback and practice round: to-dos and implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or superpowers:subagent-driven-development) to carry out this plan task by task. Write each task's tests first, and see them fail, before changing code.

**Goal:** Act on the instructors' notes from the last class, and let students practise for 5 minutes before Round 1 counts.

**Status:** Plan only. Nothing here has been built.

**Repos:** `AI-Joke-Factory` (frontend, FE) and `jokefactory_be` (backend, BE).

---

## 1. To-do list

| # | To-do | Why | Where |
|---|---|---|---|
| **A** | **Quick fixes** | | |
| A1 | Price per joke defaults to $2 | One sale covers 4 published jokes instead of 2, so more teams can reach a profit | FE + BE |
| A2 | Random customers never want "Other" | Teams cannot aim at "Other", so feedback on it teaches nothing | FE |
| A3 | "up to 10 jokes" becomes "1 to 10 jokes" | "Up to 10" pulls teams towards 10; Round 2 is about small batches | FE |
| A4 | Remove moving jokes up and down | Order has no effect, so the control suggests a ranking that does not exist | FE |
| A5 | Remove the "Discard" label on each joke | It reads like a verdict before Marketing has decided | FE |
| A6 | "Released" becomes "Published" everywhere | One action, one name, the same as in the new plot | FE |
| **B** | **Starting a round** | | |
| B1 | Round 2 can only start after "Show teammates" is pressed, then a confirm | The instructor started Round 2 before showing teams, and nothing stopped them | FE |
| **C** | **Practice round** | | |
| C1 | 5-minute practice that never touches Round 1 | Students learn the screens without the clock or costs counting | BE |
| C2 | "Start practice" and "Start Round 1" side by side | Practice is optional, and the two must not be confused | FE |
| C3 | Students see a "Practice" label and countdown | They should feel free to make mistakes | FE |
| **D** | **Walkthrough status** | | |
| D1 | Instructor sees that teams are assigned and who is still in the walkthrough | Today the room goes quiet and the instructor cannot tell why, or when to start | FE + BE |
| **E** | **Plots** | | |
| E1 | New class plot: wasted, published but never sold, sold | Shows the Lean result at a glance: fewer jokes made, more of them sold | FE + BE |
| E2 | Per-team plots show both rounds: bar and dot | The lesson is each team's change, which today needs switching and remembering | FE |
| E3 | Debrief becomes the after-game story; Live keeps only what helps during a round | Today Debrief is one table that mostly repeats Live, so there is nothing to teach from | FE |
| **F** | **Full check, then deploy when Frank says so** | | both |

## 2. Decisions

**Settled by Frank**
- Practice lasts 5 minutes.
- Practice is optional, with its button next to the real start button.
- The instructor must be able to see that teams are assigned and in the walkthrough.
- Round 2 cannot start until teammates have been shown.
- The default price is $2 and the default customer budget stays $5. Both stay editable in Setup. The instructors get an email suggesting a higher budget.

**Defaults used unless Frank changes them**

| Question | Default | Reason |
|---|---|---|
| "None of the above" humor style | Also excluded | Same problem as "Other" |
| Which plots stay | Never sold, work in process, and discards over time. The new class plot replaces the fourth, "% sold by minute sent" | The 2 December email asked for those three by name; the fourth was never requested |
| What Live and Debrief each hold | See Task E3 | Live answers "what needs me now?", Debrief answers "what did we learn?" |
| Jokes Marketing never decided on | Count as wasted once the round ends | They were made and never published |
| Ending practice early | Allowed, through a quiet button | Otherwise a ready class has to wait out the 5 minutes |
| Practices per game | One; Reset Game allows another | Keeps the start of class simple |

**Still missing:** the "changes we discussed after the session" are not in this plan. Frank needs to send them.

## 3. How the start of class will work

| Moment | Instructor sees | Students see |
|---|---|---|
| Pairs sign in | "18 pairs signed in. Assign teams to begin." Both start buttons are off. | Waiting room |
| Teams assigned | "Teams assigned. Students are in the walkthrough: 9 of 18 pairs done." | The 1-minute walkthrough |
| Everyone is done | "All 18 pairs finished the walkthrough. Ready to start." | Their own screen, not started |
| **Start practice** | "Practice is running, 4:12 left. Nothing counts." | The real screen, labelled "Practice", with a countdown |
| 5 minutes pass | "Practice is over. Start Round 1 when the room is ready." | "Practice is over. Everything is back to zero." |
| **Start Round 1** | Confirm, then "Round 1 is running" | Round 1 at 0:00, full balance, same team |

The instructor can skip from "Teams assigned" straight to **Start Round 1**.

---

## 4. Implementation

### Task 0: Start from the latest code
- [ ] BE: fast-forward local `main`, which is 2 commits behind `origin/main`.
- [ ] FE: local `main` has 3 finished commits that are not pushed (queue card, queue boxes, bullet tips). Build on top of them.
- [ ] Run both test suites first, so any later failure is ours.

### Task A1: Price $2
**Files:** BE `src/core/domain/defaults.go`; FE `config/simConfig.ts`, `context.tsx` (`DEFAULT_MARKET_PRICE`).
- [ ] Change the default from 1 to 2 in all three places. If they differ, the tour quotes one price and the game charges another.
- [ ] Update tests that rely on the default. Leave tests that set their own price.
- [ ] Rounds already stored keep $1 until **Reset Game**, so reset the live site after deploying.

**Done when:** after a reset, Setup shows $2.00, the Marketing tour says each sale earns $2, and one sale adds $2 to profit.

### Task A2: No "Other" customer
**Files:** FE `services/randomProfile.ts` and its test.
- [ ] Add a short list of levels a random customer never gets: Topic "Other", Humor Style "None of the above".
- [ ] Filter **both** draws, `randomIdealProfile` and the `differ` step in `randomRound2Profile`. Filtering only the first would let "Other" back in for Round 2.
- [ ] Instructors can still pick these by hand, and the AI can still label a joke with them.

**Done when:** 10,000 seeded draws for each round contain neither, and Round 2 still differs from Round 1 on topic and at least 3 criteria.

### Task A3: "1 to 10 jokes"
**Files:** FE `views/JokeMaker.tsx:164`, `components/instructor/SetupTab.tsx:122`, `services/tour/tourSteps.ts:52`, `context.tsx:2072`.
- [ ] Use "1 to N" in all four, with N still read from the round's setting.

**Done when:** no student or instructor text says "up to N jokes".

### Tasks A4 and A5: Simpler joke rows
**Files:** FE `components/marketing/JokePick.tsx`, `views/QualityControl.tsx`.
- [ ] Remove the up and down arrows, the drag handle, dragging, and the reorder code behind them. Jokes stay in the order they were written.
- [ ] Show no label on an unticked joke. Keep "Needs a title" and "To market" on ticked ones, because they say what is left to do.
- [ ] Keep the sentence above the list and the "Selling 3, discarding 2" tally. They still explain what happens to the rest.

**Done when:** a batch can be ticked, titled and published by mouse and by keyboard, with no arrows, drag handle or "Discard" label.

### Task A6: "Published"
**Files:** FE, about 30 visible strings in `views/`, `components/` and `services/tour/`.
- [ ] Change what people read: buttons, stage names, tips, charts, Setup, tour, waiting room, pop-ups.
- [ ] Leave internal names such as `mk-release` alone. Renaming them adds risk and nobody sees them.
- [ ] Add a test that renders each screen and fails if "releas" appears in visible text, so the old word cannot return.

**Done when:** that test passes on every student and instructor screen.

### Task B1: Round 2 start
**Files:** FE `components/instructor/ControlBar.tsx`, `views/Instructor.tsx`; new `components/instructor/StartRoundDialog.tsx`.
- [ ] Replace the small switch with a **Show teammates** button on the left. Once pressed it reads "Teammates shown" and can be pressed again to hide them.
- [ ] **Start Round 2** sits on the right and is off until teammates are showing. A line beside it says why: "Show teammates first."
- [ ] Use the server's own "teammates showing" value, so a refresh or a second instructor laptop agrees. Hiding teammates turns Start off again.
- [ ] Start Round 2 then opens a confirm: "Students have seen their teammates. Start Round 2?"
- [ ] Use the same dialog for Round 1 (Task C2).

**Why block it and also confirm?** The block stops the mistake from the last class. The confirm stops a stray click, because starting a round cannot be undone.

**Done when:** Round 2 cannot be started from the screen before teammates are shown, including after a refresh, and one click never starts it.

### Task C1: Practice in the backend
**Key choice: practice is its own hidden round, not Round 1 reset afterwards.** Wiping Round 1 risks leaving something behind, such as a joke still being scored or a batch sent in the last second. With a separate round, Round 1 starts clean because it was never used.

**Files:** BE new migration `0012_practice_round.sql`; `round_repo.go`, `mapper.go`, `entities.go`, `instructor.go`, `round.go`, `dto/round.go`, `server.go`, `memstore.go`.
- [ ] Migration: add `rounds.is_practice` (default false). The practice row has a fixed id (1000) and `round_number` 1, so every Round 1 rule applies to it unchanged.
- [ ] `ListRounds` and `GetLatestRound` leave practice out. Leaderboards, Debrief, saved records and login then never see it.
- [ ] `POST /v1/instructor/practice/start`:
  - copies Round 1's current Setup
  - takes a random `ideal_profile` that differs from Round 1's, so practice gives away nothing about the real customer
  - sizes the market and starts
  - answers 409 if no team is seated, Round 1 has started, or practice was already used
- [ ] `GET /v1/rounds/active` adds a separate `practice` object: the round, its status and `ends_at`. It stays out of `rounds`, so an older frontend keeps working during a deploy.
- [ ] The server ends practice, not a browser. Each poll first runs one conditional update that closes a practice older than 300 seconds. If the instructor's laptop sleeps, students' polls still end it.
- [ ] Ending early uses the existing end-round route. Starting Round 1 while practice runs is refused.
- [ ] Reset Game clears practice too.

**Done when tests show:**
- practice ends at 300 seconds and not at 299
- a batch sent after the end is refused
- a joke still being scored at the end never appears in Round 1
- Round 1 then starts with 0 batches, 0 sales, a full balance, the same teams and its own Setup

### Task C2: The two start buttons
**Files:** FE `ControlBar.tsx`, `services/instructorPhase.ts` (new `practice` phase), `context.tsx`, `views/Instructor.tsx`, `components/instructor/LiveTab.tsx`.

| | Start practice | Start Round 1 |
|---|---|---|
| Place | Left | Right |
| Look | White, navy outline | Solid gold, as today |
| Line under it | "5 minutes, nothing counts" | "The real game" |
| On click | Starts at once, since nothing is at stake | Opens the confirm, since only Reset Game can undo it |

- [ ] Both are off until at least one team is seated.
- [ ] While practice runs, show the countdown and a quiet **End practice** button. Start Round 1 is not shown.
- [ ] After practice, show only **Start Round 1**.
- [ ] If pairs are still in the walkthrough, the Round 1 confirm says how many.
- [ ] The Live tab says "Practice is running. Its results are not kept." instead of an empty leaderboard.

**Done when:** each phase shows exactly the buttons above, and double-clicking either one starts only one round.

### Task C3: What students see in practice
**Files:** FE `context.tsx`, `services/headerRound.ts`, `components.tsx`, `views/JokeMaker.tsx`, `views/QualityControl.tsx`.
- [ ] When practice is active, screens use its round id and behave as Round 1. No separate practice screens, because students should practise on the real thing.
- [ ] The header reads "Practice" with time left, not "Round 1" with time elapsed.
- [ ] One line under the header: "Practice. Nothing here counts."
- [ ] Afterwards: "Practice is over. Everything is back to zero. Round 1 starts soon." Old batches, feedback and half-typed jokes are cleared.
- [ ] The tour rule stays: it never opens while practice or a round is running.

**Done when:** in a browser, a pair plays practice, sees it end by itself, and starts Round 1 with empty screens and no refresh.

### Task D1: Walkthrough status
The server does not know this today; each browser only remembers it for itself. A fixed "students are in the walkthrough" message would sometimes be wrong, so the students' screens report it.

**Files:** BE the same migration, plus `user_repo.go`, `session.go`, `stats_repo.go` (lobby); FE `components.tsx` (`TutorialLauncher`), `ControlBar.tsx`, `TeamsTab.tsx`, new `services/walkthroughStatus.ts`.
- [ ] BE: add `users.walkthrough` (empty, `STARTED` or `DONE`), `POST /v1/session/walkthrough`, and the value on each lobby member.
- [ ] FE: report `STARTED` when the tour opens and `DONE` when it is finished, skipped or already seen in that browser. If a report fails, the tour carries on.
- [ ] A pair moved to the other role gets that role's tour and reports again.
- [ ] Control bar: the messages in section 3. Teams tab: "In walkthrough" or "Ready" beside each pair.
- [ ] It informs and never blocks. One pair with a closed laptop must not hold up the class.

**Done when:** with two student browsers, the count moves from 0 of 2 to 2 of 2 as each finishes, within a few seconds.

### Task E1: The new class plot
**Files:** FE new `components/leanCharts/JokeOutcomesChart.tsx`, `services/leanCharts.ts`; BE `lean_charts.go`, `lean_charts_repo.go`.
- [ ] One stacked bar per round, as in the sketch: green **Published, sold** at the bottom, orange **Published, never sold**, grey **Wasted, never published** on top. Print the number in each part, so it does not rely on colour.
- [ ] Count jokes, not sales. Use each batch's `sold`, which counts distinct jokes. Total sales would be wrong, because one joke can sell many times.
- [ ] Wasted = discarded, plus undecided once the round has ended. While it runs, undecided jokes are listed as "still with Marketing".
- [ ] BE: add `split` to each batch. Today an unopened batch is reported as full size, so an unopened Round 2 batch of 3 would count as 10. Round 1 batches are always 5 and can be counted; in Round 2, a note says how many unopened batches are left out.

**Done when:** the three parts add up to the jokes made, and a joke sold 5 times counts once.

### Task E2: Bar and dot
**Files:** FE `NeverSoldChart.tsx`, `WipInventoryChart.tsx`, `services/leanCharts.ts`, `services/wipRows.ts`.
- [ ] Bar for Round 2, dot for Round 1, one row per team, with a legend. Before Round 2 starts, Round 1 is the bar and there is no dot.
- [ ] Sort by the bar, so the round being discussed sets the order.
- [ ] For work in process, compare each team's **average** number of jokes waiting over the round. The pile at the final moment depends on when the instructor pressed End.

**Done when:** it stays readable with 20 teams, and a team that played only one round shows only that mark.

### Task E3: Debrief tells the story
**Files:** FE `DebriefTab.tsx`, `LiveTab.tsx`, `LeanChartsPanel.tsx`, new `services/debriefStory.ts`; reuse `IdealExampleCard.tsx`; delete `LearningCyclesChart.tsx` and its code.

**Live, during a round:** class totals, leaderboard, work in process right now, live market. Everything else moves to Debrief.

**Debrief, after a round, from top to bottom:**
1. **What happened:** the new class plot, with one line of plain numbers under it, such as "Round 1: 240 made, 18% sold. Round 2: 130 made, 47% sold."
2. **Why:** the three plots the instructors asked to keep. % never sold and work in process per team (both rounds, bar and dot), then jokes discarded over time (both rounds, two lines, as today).
3. **What customers wanted:** each round's hidden customer, the example ideal joke, and the best-selling jokes.
4. **Each team:** the existing Round 1 and Round 2 table.

- [ ] Parts 1 and 2 show Round 1 alone as soon as Round 1 ends, and both rounds once Round 2 starts.
- [ ] Part 3 appears only after Round 2 ends. Debrief may be on the projector between rounds, and the hidden customer must not be given away.
- [ ] Titles and the line of numbers state facts only, never a lesson such as "smaller batches, faster feedback". The 2 December email asked for this, because a class's results may not match the lesson.
- [ ] Everything here already exists in the backend, apart from the `split` field in Task E1.

**Done when:** an instructor can run the discussion from Debrief alone, from top to bottom, without changing tabs or rounds.

### Task F: Check the whole class, then deploy
- [ ] All tests, type checks and builds in both repos.
- [ ] A full class on the local stack, in real browsers: sign in, assign, walkthrough, practice, Round 1, show teammates, Round 2, Debrief.
- [ ] Also check: skipping practice; a pair joining mid-practice; refreshing mid-practice; the instructor closing their laptop during practice; Reset Game after practice.
- [ ] Update the in-app instructor guide and `docs/lean-market-mode.md`.
- [ ] **Stop and ask Frank.** Then deploy the backend first, the frontend second, and press Reset Game on the live site so the $2 price applies.

## 5. Order and risk

**A, B, C, D, E, F.** A is small and useful on its own. B builds the confirm that C reuses. D goes after C because both change the same control bar. E stands alone and could ship separately.

| Risk | How the plan handles it |
|---|---|
| Practice leaks into Round 1 | Separate round, plus a test for a joke scored after practice ends |
| Practice never ends | The server ends it, whichever browser is open |
| Instructor presses the wrong start button | Different look, a line under each, and a confirm on the real one |
| At $2 with a $5 budget, each customer buys 2 jokes, not 5, so more jokes may never sell | Email the instructors; a $10 budget in Setup brings it back to 5 |
| Old frontend with new backend during a deploy | Every API change only adds fields |
