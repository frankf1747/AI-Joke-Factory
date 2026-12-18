# Lean market mode: a guide for instructors

This guide explains how to run the Joke Factory in **Lean market mode**: the one lesson it teaches,
how a 90-minute class runs, what each person sees on which screen, what things cost, how the
simulated customers buy, and how to debrief.

Everything here describes the code on `main` in both repositories, plus the simpler Marketing desk
and the full customer feedback list (every published joke, with its sales). Lean is the only mode the
screens play: **Reset game** makes both rounds Lean, and no screen offers another mode.

---

## 1. Goal

One lesson, one rule set:

- In **Round 1**, the Joke Maker keeps pushing jokes in batches of exactly 5.
- In **Round 2**, the team discovers that smaller batches bring faster feedback and faster
  improvement.

Both rounds keep the same rules and the same costs, so a change in results comes from how the team
played. Two things differ: the batch size, which is the lever the lesson is about, and the hidden
ideal joke, which the instructor sets for each round (a random Round 2 customer is drawn to differ
from Round 1's, section 4).

Money is simple: **one cost**, the publishing cost, charged when Marketing publishes a joke (section 3).
The Joke Maker's screen names no cost. With no setup cost the best batch is small, and Round 2's
advantage comes from flow and feedback: customers arrive steadily and each shops once, so a joke
that is not yet on the market misses every customer who came before it; and a small batch sells
sooner, so Marketing sees sooner which criteria the sold jokes landed.

---

## 2. The rules

| Rule | Round 1 | Round 2 |
|---|---|---|
| Jokes per batch | **exactly 5** | **1 to 10**, the team's choice |
| Work-in-progress limit | none | none |
| Costs | the same | the same |
| Customers | **2 a minute per team**, from Start until you end the round | the same, as a fresh market |
| Buy threshold | 3.5 of 6 | 3.5 of 6 |
| Uncertainty around the threshold | ±0.5 | ±0.5 |
| Customer budget, price per sale | $5, $1 | $5, $1 |
| Most sales per joke | 20, then it is sold out | 20, then it is sold out |
| Starting balance | $20 per team | $20 per team |

**Reset game** sets all of this: both rounds Lean, Round 1 batches of exactly 5, Round 2 batches of
1 to 10, the publishing cost of section 3 (every other cost 0), 2 customers a minute per team, buy
threshold 3.5, uncertainty 0.5, customer budget $5, price $1, 20 sales at most per joke, starting
balance $20, no WIP limit. It also
clears practice, every team, batch and sale, both rounds' hidden ideal jokes, and every student account, so
students log in again after a reset.

Suggested timeline for a 90-minute session (about 65 minutes of game time). Rounds do not end on
their own: the round lengths below are suggestions, and customers keep coming until you press End.

| Step | Time | Instructor (Instructor screen) | Joke Makers | Marketing |
|---|---|---|---|---|
| Setup | 10 min | Presses **Reset game** at the bottom of the Setup tab if a previous class played, seats the pairs on the Teams tab, sets the hidden ideal joke on the Setup tab. Explains the publishing cost (section 3). The control bar counts the pairs that have finished the walkthrough. | Log in, take their seat. The guided tour opens on their first visit. | Log in, take their seat, take the tour, read "What customers judge" (the 6 criteria; hover each for its meaning). |
| Practice (optional) | 5 min | Presses **Start practice**. It ends on its own after 5 minutes, or press **End practice**. | Try the real screen. Nothing counts. | The same. |
| Round 1 | 15 min | Presses **Start Round 1** in the control bar and confirms. Watches the Live tab, calls out cues (section 6). Presses **End Round 1** when ready (about 15 minutes). | Write batches of exactly 5 and press **Send to Marketing**. | Split each batch, choose jokes, give each a title, **Publish to market**. Open "Costs and wait times" to see where the sales went. |
| Debrief 1 | 10 min | Shows the Debrief tab, which has Round 1 alone until Round 2 starts. Asks where the money went. | Discuss. | Discuss; read the Customer feedback card. |
| Round 2 | 15 min | Checks Round 2's hidden ideal joke on the Setup tab, presses **Show teammates**, then **Start Round 2** (off until teammates are shown) and confirms. Ends it when ready. | Batches of 1 to 10 jokes, their choice. | Same desk; in Round 2 Marketing may also discard a whole batch. |
| Debrief 2 | 15+ min | Presses **Open debrief** and works through the debrief prompts in section 6. | Discuss. | Discuss. |

Customers arrive at a steady rate for as long as a round runs. Ending a round stops arrivals;
customers who arrived since the last refresh still shop before the round closes.

---

## 3. Costs: one publishing cost

| Cost | When it is charged | Who | Default |
|---|---|---|---|
| **Publishing cost** | Once for each joke Marketing publishes | Marketing | **$0.25 per joke** |

```
profit  = sales × $1 − publishing cost
balance = $20 starting balance + profit
```

A joke can be bought by up to 20 customers, and each sale earns $1, so one sale covers the cost of
publishing four jokes and one joke can earn $20 at most. A published joke that never sells costs $0.25
and earns nothing.

Every other cost is 0 by default: hosting, shipping, storage and discard. **A cost that is 0 is not
shown**: not on the leaderboard, Marketing's screen or the tour, and the Setup tab shows only the
Publishing cost field. The backend still
accepts each of them (hosting per joke-minute a published joke has not sold, shipping by batch size,
storage while a batch waits on Marketing's desk, discard per dropped joke), so a round whose
hosting, shipping, storage or discard is set above 0 (through the API) shows that cost again on
every screen. The Setup tab shows a hosting, shipping or storage field only while that cost is above
0, and never a discard field.

The costs and the customer settings are one set for the whole class: **Apply** on the Setup tab
writes them to every round that has not started, and a round's settings lock once it starts.

**Waiting still costs, just not as a fee.** A batch held on Marketing's desk is charged nothing, but
the customers who arrive meanwhile cannot buy it, and each customer shops once and never comes
back. A published joke also reaches the market only after the AI customer has classified it.

**Worked example** (illustrative numbers, at the default amounts):

*A pushing team in Round 1.* Sends 8 batches of 5 and Marketing publishes all 40 jokes: publishing cost
40 × $0.25 = $10.00. With 60 sales: profit $60.00 − $10.00 = $50.00, balance $70.00.

*A team that learned, in Round 2.* Publishes 20 jokes ($5.00) that are better aimed. With 80 sales:
profit $75.00, balance $95.00. It published less and earned more.

---

## 4. Who sees what

### Instructor

**Control bar.** The **Round 1 / Round 2** switch only changes which round the leaderboard, charts
and debrief show. Beside it, the bar says where the class is and offers what matters now:

| The class is | The bar says | Buttons |
|---|---|---|
| Signing in | "Waiting for students", then "Teams not assigned yet" | **Start practice** and **Start Round 1**, both off until a team is seated |
| Seated | "Teams assigned" and "Students are in the walkthrough: 5 of 8 pairs done", then "Ready to start" | **Start practice** (outlined, "5 minutes, nothing counts") and **Start Round 1** (gold, "The real game") |
| In practice | "Practice is running" with the time left | **End practice** |
| Past practice | "Practice is over" | **Start Round 1** |
| In Round 1 | "Round 1 is running" | **End Round 1** |
| Between rounds | "Round 1 is over" | **Show teammates**, then **Start Round 2**, which is off until teammates are shown |
| In Round 2 | "Round 2 is running" | **End Round 2** |
| Done | "Class is over" | **Open debrief** |

Starting or ending a round asks you to confirm. While a round
runs it reads "{n} teams playing. Customers keep arriving until you end the round."

**Practice.** Optional, once per class, before Round 1. The same teams play on the real screens,
with Round 1's rules, for 5 minutes; the server ends it even if your laptop is closed. Customers in
practice want a random joke, never the one you set for Round 1, so nothing is given away. Every
student screen says "Practice. Nothing here counts." Afterwards every team is back to zero batches,
sales and costs, with its full starting balance, and the teams, roles and settings stay. Practice
never appears in the leaderboard, the Debrief or a saved run record. **Reset game** is different: it
clears everything, including teams and accounts.

**Teams tab.** Until Round 1 starts, each seated pair shows "Not opened yet", "In walkthrough" or
"Ready". Auto-assign is off during practice and while a round runs.

**Setup tab.** It edits the round in play. A banner says what is locked ("Round 1 is running.
Settings are locked until it ends; the ideal joke is locked too.", "Round 1 is over and its settings
are locked. Changes now apply to Round 2.", "Both rounds are over. Settings are read-only."). The
fields come in four groups:

| Group | Label on screen | What it does |
|---|---|---|
| Customers | **Customers arriving each minute** (per team) | Customers per staffed team who arrive every minute. The hint gives the class total for the teams in the lobby, for example "About 40 a minute for 20 teams. They keep coming until you end the round." |
| Customers | **Buy threshold** (of 6) | The fit a customer needs before buying a joke. |
| Customers | **Uncertainty** (±) | Each customer's threshold may differ by up to this much. 0 means all use the buy threshold. |
| Customers | **Most sales per joke** | How many times one joke can sell; then it is sold out. 0 means no limit. |
| Customers | **Customer budget** | What each customer can spend. |
| Money | **Starting balance** (per team) | Each team's cash at the start. Balance is this plus profit. |
| Money | **Price per sale** | What a customer pays for a joke. |
| Costs | **Publishing cost** (per joke) | Once for every joke Marketing publishes. |
| Batches | Round 1: exactly 5 jokes; Round 2: 1 to 10 jokes | Shown as text (Reset game sets them; they are not edited here). |

The Customers group also says "Rounds don't end on their own." Costs shows **Publishing cost** only.
**Hosting, unsold on the market**, **Shipping per batch, by size** and **Storage, waiting on
Marketing** appear only while the round charges them, that is when their stored amount is above 0.

Changes take effect when you press **Apply**, which shows how many changes it will send; changed
fields are outlined. The shared settings (arrival rate, buy threshold, uncertainty, most sales per joke, starting balance
and the costs) are written to every round that has not started yet (both rounds before Round 1), and
the note beside the button says so, for example "Settings applied to Rounds 1 and 2". Customer
budget and price per sale go to the round in play. The shared settings lock once a round has
started: they are greyed out, and the server refuses a change ("Costs and market settings can't
change once a round has started.").

**Hidden ideal joke.** The right side of the Setup tab sets "What the AI customers want. Students
never see this.": three topics, and one choice each for Length, Humor Style, Complexity and Wordplay (Title Fit
has no ideal; it grades the title against its own joke). **Pick random customer** fills every
choice and never picks the topic Other or the humor style None of the above; **Use defaults** sets Medium, the topics Work, Animals and Food, Observational, Moderate, Medium. Round 2 needs no
choice: pressing Start for Round 2 always draws a new random customer with three topics Round 1 did
not have, and that differs from Round 1 on at least 3 of the five, so the instructor cannot forget to change
it (until then the choices read "Random at start"). Round 1 will not start until every choice is set. Once a round starts, an **Example ideal joke** card above the
choices shows a joke the AI wrote to that profile and how the grader scored it.

**Live tab.** At the top, four totals: **Sales, all teams**, **Profit, all teams** (with best and
worst), **Published, never sold** (with its share of published jokes) and **Costs paid**.

**Leaderboard.** "Leaderboard, Round n" (ranked by profit; click a column to sort) has the columns
**#**, **Team**, **Balance**, **Profit**, **Sales**, **Published**, **Discarded**, **Never sold**
and **Costs**:

| Column | Meaning |
|---|---|
| **Balance** | Starting balance plus profit. |
| **Never sold** | Published jokes with no sale at all. |
| **Costs** | Every cost the round charges, so far: the publishing cost by default. A small bar is split by cost; hover it for each amount. |

Profit already has every cost subtracted. **Present** opens a full-screen, large-type copy for the
room. Below it, **Work-in-process inventory** shows the jokes waiting for Marketing in the round in
view, one row per team, most first: the pile right now with a class-average tick, and its trend.
Click a team for its full chart. Then **Live market** lists the published jokes, best sellers first,
and marks the ones that are sold out.
The plots that compare the rounds are in the Debrief.

**Debrief tab.** Read it top to bottom. Round 1 stands alone until Round 2 starts.

| Section | What it shows | How to read it |
|---|---|---|
| **What happened to every joke** | One stacked bar per round for the whole class: sold (green, bottom), published but never sold (orange), wasted and never published (grey, top). Wasted means Marketing discarded it, or the round ended before Marketing decided. | Both bars share one scale, so a round that made fewer jokes is shorter. A joke that sold several times counts once. |
| **% of jokes published but never sold** | One row per team: the bar is Round 2, the dot is Round 1. | A dot to the right of its bar means fewer jokes went unsold in Round 2. |
| **Work-in-process inventory** | Jokes waiting for Marketing, averaged over the round, with the same bar and dot. | A growing pile is jokes customers cannot buy yet. |
| **Jokes discarded by Marketing over time** | The running total across the class, one line per round (Round 1 grey, Round 2 navy). | Many discards late in a round mean work that never reached the market. |
| **What customers wanted** | Each round's three topics, with the share of customers who wanted each, the jokes published about it and its share of sales; the rest of the hidden customer; the AI's example of a joke written for it, and the three best sellers. Shown only once Round 2 has ended, so it is safe to project this tab between the rounds. | A topic with 30% of customers and 5% of sales is demand nobody served. |
| **Round 1 vs Round 2** | Per team: profit in each round and its change, jokes never sold, and costs. Also holds **Save run record**. | Who improved, and by how much. |

Until Marketing opens a Round 2 batch, its size is unknown. The first chart leaves such batches out
and says how many; the work-in-process plots count each as 5 jokes.

### Joke Maker

The Joke Maker writes jokes with an AI tool, pastes the whole reply in, ticks "I certify these jokes
are not offensive." and presses **Send to Marketing**. The brief reads "Round 1: make exactly 5
jokes per batch" or "Round 2: make 1 to 10 jokes per batch", then "with any AI tool and paste the
whole response below. Marketing will split it into individual jokes." Its screen and its tour name no
cost. There is no WIP limit: the Joke Maker can always send.

The **Next step** line is the first row of the Production line card. It gives one instruction, the
first that applies:

1. Before the round (and between rounds): "Get your AI tool ready. The round starts soon." Once
   Round 2 has ended: "Round over. Join the debrief."
2. Round 2, the last batch had 6 or more jokes: "Big batches wait longer for feedback. Try 2 or 3
   jokes next." (amber)
3. Marketing's desk is empty: "Marketing's desk is empty. Send your next batch of 5." (Round 1) or
   "Marketing's desk is empty. Send a small batch now." (Round 2)
4. No batch sent for 90 s: "No batch sent in 90 s. Keep the line moving." (amber)
5. Otherwise: "Keep writing. Every batch is another chance to sell."

The **Value stream** has one row per batch sent, newest first, each joke a square: outlined while
with Marketing, green once sold, amber while on the market with no buyer yet, grey when Marketing
did not publish it. Opening a row shows each joke with its state ("1 buyer", "Sold out, 20 buyers", "No buyer yet", "Not
published by Marketing"). **Jokes by stage** counts the batches still with Marketing, then the jokes
on the market (Sold, No buyer yet) and those Not published. A joke that sold stays Sold.

There is no written note between the seats: Marketing tells the Joke Maker in person what customers
said. The Joke Maker does not see the customer feedback panel.

### Both student screens

The **Scoreboard** shows the team's rank by profit, its **Balance** (starting balance plus profit),
how many published jokes have found a buyer ("Found a buyer {n} of {m} on market") and the number of
sales. When the team's sales go up, a balloon floats up saying "Congratulations, you sold a joke!"
(or "you sold {n} jokes!") with a short chime, and pops after a few seconds. At most one balloon
appears every 10 seconds; sales made before the page loaded never count; the sound can be turned
off from the balloon.

Between the rounds, once the instructor presses **Show teammates**, both screens show a
"Meet Your Team" pop-up listing the team members. It closes when Round 2 starts.

The Joke Maker's **More numbers** holds Created to Publish, Batches and Content Waste.

### Marketing

The next waiting batch appears on the **Marketing desk** automatically ("Split the batch, choose
what to sell, then publish it to the market."). The batches behind it wait in a **Queue**: small
numbered boxes (B-12, B-13, ...) to the left of the desk, next up at the top. They cannot be
clicked; a batch becomes workable when it reaches the desk. A bar above the desk names the batch
and shows where Marketing is: Split, Choose, Publish. There is no batch timer.

1. **Split.** Click between two jokes and press Enter (or **Cut**) to cut the text into jokes; the
   wording stays as written. Round 1 needs exactly 5 jokes, Round 2 takes 1 to 10. **Confirm, next**
   moves on.
2. **Choose.** "Choose what to sell. Every joke you sell needs a **title**. The rest are discarded."
   Marketing ticks jokes and writes a title for each one it sells; the jokes stay in the order the
   Joke Maker wrote them. There is no topic picker: the AI
   customer reads up to two topics from the joke itself. **Back to splitting** re-opens the split.
3. **Publish.** The footer reads "Selling {n}, discarding {m}, costs $x" and **Publish to market**
   sends the chosen jokes. In Round 1 at least one joke must be published; in Round 2, with nothing
   ticked, the button becomes **Discard batch** and drops the whole batch.

With nothing on the desk it reads "Desk is clear" and recaps the last batch ("{n} to market, {m}
discarded"), or "Round over. Nothing more to publish." after the round. Marketing writes no note to
the Joke Maker and has no Next step line.

**Decision clock.** Once a split batch is on the choose stage, two pop-ups push Marketing to
decide:

- After **60 s**, the first: "Time to ship something" in Round 1, "Time to make a call" in Round 2.
  In Round 1, if nothing is ticked, it ticks the top joke ("We've selected your top joke to get you
  started. Change it if you disagree."). In Round 2 it ticks nothing and suggests passing on the
  batch if none of it is worth selling. **Keep choosing** closes it.
- **45 s** after the first is closed, the second: "Ready to publish this one?" (or "these?") with a
  title field for each chosen joke and a **Publish** button. In Round 2 with nothing ticked it reads
  "Publish or pass?" and offers **Publish nothing**. Closing it ends the clock for that batch.

Publishing cancels any pending pop-up, and a new batch starts the clock again. The pop-ups never open
during the guided tour.

A collapsed **Costs and wait times** disclosure under the Scoreboard holds two charts and two counts:

| Item | What it shows |
|---|---|
| **Where your sales went** | The publishing costs, and what is left as profit (plus any other cost the round charges). |
| **How long a joke waits, on average** | "With Marketing", then "Waiting for first buyer". |
| Content Backlog, Content Waste | Batches waiting for Marketing; jokes discarded. |

The **Customer feedback** card lists every joke the team published, newest first, in a list that
scrolls ("{n} published jokes, newest first. Hover or tap a title to read the joke."):

- Each joke shows its title; hover (or tap) it to read the joke. Top right is how often it sold:
  "Not sold yet", "Sold once", "Sold {n} times" or, at the limit, "Sold out, 20 sales". The line under
  the card's title gives the limit ("A joke sells out after 20 sales.").
- Every published joke, sold or not, shows a red box with a thumbs down for each criterion it
  missed, with the joke's own level on it (Humor Style "Pun"), and a green box with a thumbs up
  and the criterion's name only (no level, so the card does not spell out the ideal) for each one
  it landed. A criterion lands when it
  earns at least 0.75 of its point, so Length, Complexity and Wordplay land only on the exact level
  and Title Fit lands at Strong or Perfect. A level one step off still earns half a point toward
  the sale, so a sold joke can still show red boxes (two landed plus four near misses is a fit of
  4). Hover or tap a box for what the criterion means, its levels, and, on a red box, this joke's level.
- Topic lands when the joke is about any of the round's three topics. Nothing says how many customers
  want it: teams work that out from their sales.
- A joke the customers have not judged yet shows no boxes.
- A joke the AI read as several jokes says "This is {n} jokes published as one, so no customer will
  buy it. Cut them apart before you publish."

There is no pop-out window. Below the card, **What customers judge** shows the six criteria as
labels; hover one for its definition and levels.

### The guided tour

Each student role has a tour of about a minute (9 steps for the Joke Maker, 9 for Marketing),
played on sample data. It opens by itself on a student's first visit in that browser, but never while
a round is running. A pair seated mid-round gets a **Take the tour** link in the header instead; if
they neither take nor dismiss it, the tour opens once Round 1 ends, before Round 2. After Round 2
nothing opens by itself. Seat
students before you press Start and everyone sees it first. Each step
plays a short demo, then waits for **Next**; nothing advances on its own. The last step's button is
**Start**. The question-mark button in the header ("Replay the 1-minute tour") plays it again.
Marketing's tour names only the costs the round charges ("Every joke you publish costs $0.25.
Publish jokes that will sell." at the defaults). Both tours say that a joke sells out after 20 sales.

---

## 5. How customers buy

A joke's **fit** is how well it matches the round's hidden ideal joke: the sum of its scores on six
criteria, from 0 to 6.

| Criterion | Levels | Score |
|---|---|---|
| **Length** | Short (up to 15 words), Medium (16 to 40), Long (over 40); counted in code | 1 on the ideal level, 0.5 one level away, else 0 |
| **Topic** | 15 topics; the AI gives each joke one or two | 1 when the topic this customer wants is one of the joke's, else 0 |
| **Humor Style** | Pun, Observational, Irony, Absurdity, Exaggeration, Self-deprecating, Anti-joke, None of the above | 1 on the ideal, else 0 |
| **Complexity** | Simple, Moderate, Thoughtful, Expert | 1 on the ideal level, 0.5 one level away, else 0 |
| **Wordplay** | None, Medium, Heavy | 1 on the ideal level, 0.5 one level away, else 0 |
| **Title Fit** | Perfect, Strong, Moderate, Weak, Mismatch: how well Marketing's title names what the joke is about | 1, 0.75, 0.5, 0.25, 0 |

**Customers want different topics.** A round has three topics. Of every ten customers, five want the
first, three the second and two the third, always in that split and spread evenly over the round.
They agree on the other five criteria. So a joke's fit can differ by one point between customers: a
Work joke that scores 3 on everything else is a 4 for a customer who wants Work, who may buy it,
and a 3 for everyone else, who will not. A joke about two of the topics suits customers of both,
and a joke that scores 4 without its topic can sell to anyone. Sales follow the 50/30/20 split only
as far as teams publish jokes on those topics.

The AI customer judges each joke on its own, from its title and text. It also counts how many
separate jokes the text holds: a published joke that holds several jokes gets a fit of 0 and is never
offered to a customer.

- **Arrival.** At Start the backend counts the teams with a Joke Maker or Marketing seat (at least
  1). Customers then arrive evenly at 2 a minute per such team until the round ends: with 20 teams,
  40 a minute. Each round creates its own customers as they arrive, so Round 2 starts with a fresh
  market.
- **Shopping once.** An arriving customer looks at every published joke that has been classified
  and whose fit for them is at least their threshold (somewhere from 3 to 4: 3.5 give or take 0.5), and
  buys up to 5 (budget ÷ price, rounded down: $5 ÷ $1), one weighted pick at a time: a joke's weight is 5 to the power of its fit, so one
  fit point higher is five times as likely to be picked. A customer never buys two jokes with the
  same text. Then they leave for good; there are no swaps. Many customers can buy the same joke, up to its limit.
- **Selling out.** A joke leaves the market after 20 sales (**Most sales per joke** on the Setup tab;
  0 means no limit). A team that publishes the same text again shares the same 20, whatever its title,
  capitals or spacing; a reworded joke counts as new, and so does another team's joke. A customer who
  finds a joke sold out picks another one they like. This is why one lucky joke cannot carry a team:
  tell students before Round 1, so "Sold out" reads as a hit and not as a fault.
- **Lost demand.** A customer who finds nothing good enough leaves with their money. Once the round
  ends, no more customers arrive.

Customers are served whenever a screen refreshes and whenever a batch finishes classification, so
within a few seconds of their arrival time.

---

## 6. Instructor playbook

### Before class

- [ ] Press **Reset game** at the bottom of the Setup tab (this also clears the ideal jokes, every
      team and every student account).
- [ ] Seat the pairs on the Teams tab: one Joke Maker and one Marketing pair per team.
- [ ] Set the hidden ideal joke and its three topics on the Setup tab; a round will not start without every choice set.
- [ ] Check the Setup tab: Round 1 exactly 5 jokes, Round 2 1 to 10; Costs showing only Publishing
      cost ($0.25); 2 customers arriving each minute per team; buy threshold 3.5 of 6; uncertainty 0.5;
      20 sales at most per joke; customer budget $5; price per sale $1; starting balance $20.
- [ ] Tell students that a joke sells out after 20 sales, and that a copy of it does not start again.

### Cues to call out during a round

- "Look at Work-in-process inventory: whose pile is waiting on Marketing's desk?"
- "Customers are arriving now. If your shelf is empty, those sales are gone."
- "Has one of your jokes sold out? That was a hit. What is your next one?"
- "Every joke you publish costs money. How many of yours have never sold?"
- Round 2: "Smaller batches are allowed now. What does that do to your feedback?"
- "Marketing: your customer feedback shows what each joke missed. Have you told your Joke Maker?"

### Debrief prompts

| # | Prompt | Look at |
|---|---|---|
| 1 | Where did your money go: publishing costs on jokes that sold, or on jokes nobody bought? | What happened to every joke; % of jokes published but never sold |
| 2 | Which batch size got feedback fastest in Round 2? | The Customer feedback card |
| 3 | Did Marketing hold batches? What did that cost? | Work-in-process inventory, Round 1 dot against Round 2 bar |
| 4 | Which team improved most from Round 1 to Round 2, and what did it change? | Profit change on the Debrief tab |
| 5 | What did Marketing discard, and when? | Jokes discarded by Marketing over time |
| 6 | Which jokes never sold, and what do their red boxes say about fit? | Never sold; the Customer feedback card |
| 7 | How did Marketing pass on what customers said, with no written note? | Ask the pairs |
| 8 | What did each round's customers want, and when did you work it out? | What customers wanted |
| 9 | Did you stay on the topic that sold first, or look for other customers? | What customers wanted: customers against sales, per topic |

**Debrief note: standing still loses.** Customers are shared by every team. A team that changes
nothing in Round 2 keeps its Round 1 behaviour while the teams around it improve, so it loses sales
to them and can end Round 2 worse off than Round 1 even though it did nothing differently. Ask the
teams that stayed the same what they expected, and what the improving teams took from them.

### Keep a record, compare runs

After a class, open the Debrief and press **Save run record** (available once Round 1 has ended).
Give it a name, say who played (Students, Bots or Mixed) and add notes if you like. It saves two
files: the record (`.jfrun.json`) and a spreadsheet (`.csv`). Keep the files; the game itself
forgets a class when you reset it. To compare, open the **Compare** tab and press **Add record
files**, then choose the records. Tick the measures that matter, say whether higher or lower is
better, and set a target for each. A rehearsal with the Bot players panel (open the Instructor
screen with `?bots=1`) is saved from the Debrief like any class (pick Bots under who played). The
pilots (`feedback-pilot`, `cost-sweep`) write their records automatically, one per class, into
`docs/pilots/<date>-…-records/`, so a rehearsal or a pilot can be compared with a real class.

---

## 7. Limits and open questions

- **The defaults have not been piloted.** The publishing cost ($0.25), price $1, 2 customers a minute per team,
  buy threshold 3.5 of 6 (±0.5), 20 sales per joke, customer budget $5 and starting balance $20 are the backend's defaults
  (`src/core/domain/defaults.go`). They were chosen with a
  simulation of made-up jokes. No report in `docs/pilots/` was run at these settings. The cost
  sweep (`scripts/pilot/cost-sweep.mts`) sweeps a listing × hosting grid and has no report in
  `docs/pilots/`. Human play will not match bot numbers exactly.
- **Evidence that feedback matters: the feedback pilot.** `scripts/pilot/feedback-pilot.mts` plays
  classes of 20 bot teams at 10× on a local stack running the trait classifier
  (`APP_LLM_MODE=traits`): five matched pairs with Round 2 batches of 3 and five with batches of 10,
  each pair identical (Balanced pace, same seed and starting jokes, every joke released) except
  that one team uses Marketing's feedback and its twin does not. Customers arrive over a scaled
  arrival window rather than at the steady rate, and the costs are a listing and a hosting fee. With
  feedback on, the Marketing bot reads the team's customer feedback and sends the Joke Maker a note
  through the API with its next release, one line per joke (`On "Office Memo No. 3": Keep: Topic.
  Change: Length, Wordplay. Wordplay: more wordplay.`); students have no such note. The Joke Maker
  bot reads every unread note, oldest first (so the newest evidence wins), and picks its next jokes
  from the trait corpus (1,000 synthetic jokes whose categories it knows) to match: keep what
  landed, avoid what missed, move one step on a scale that missed with a direction. The pilot
  computes each released joke's fit from the corpus and the round's ideal as the backend stored it
  (the bots never see it), and stops a class whose stack is not on the trait classifier. A class that
  fails or overruns its window is counted and listed in the report and is left out of the checks.
  It checks: (1) feedback teams' fit rises over Round 2 and their twins' does not; (2) feedback teams
  earn more in Round 2; (3) the gain is larger for small batches; (4) feedback is gradual (at least
  3 batches to first clear the bar); (5) about half the teams or more end Round 2 in profit, and
  Round 1 fees are 40 to 60 % of revenue. Checks 2 and 3 use paired differences: each feedback
  team's Round 2 profit minus its own twin's. For the bots, the feedback names up to three criteria
  per joke, preferring one that landed and two that missed.
- **The recorded feedback pilot predates the current rules.** `docs/pilots/2026-11-13-feedback-pilot.md`
  ran on the older twelve-criterion rubric with a bar of 8, a listing fee of $0.10 and a hosting fee
  of $0.05 per joke-minute. Its results describe that rule set, not the six criteria and the single
  publishing cost of today.
- **Read the feedback pilot as a best case.** Twins share one market: each customer shops once from
  a shelf every team stocks, so a feedback team's extra sales are partly sales its twin (or another
  team) would have made. The profit gap between twins therefore overstates the absolute gain from
  feedback. And the bots turn feedback into exact, known categories (each corpus joke's traits are
  known to them), while students do not know which categories their jokes fall into, so people will
  get less out of the same feedback.
- **The older fees pilot.** `scripts/pilot/lean-pilot.mts` still plays the persona class of the
  five-fee rule set (shipping, storage and hosting sent explicitly) with the hash classifier.
- **No pilot uses the real classifier.** The feedback pilot uses the trait classifier, the fees
  pilot the hash classifier; both are local only and refuse to start without
  `APP_LLM_HASH_CONFIRM=local-pilot-only`. In class, jokes are classified by the LLM.
- **Lean only.** No screen offers Classic mode, and Reset game makes both rounds Lean. The backend
  still contains the Classic market code (customers who buy and swap), but nothing on the screens
  starts it.

---

## 8. Earlier pilot evidence

The pilots of 2026-10-06 tested a different rule set (setup and carrying costs, and a WIP limit in
Round 2 only); the fee sweep and fees pilot of 2026-10-11 and the feedback pilot of 2026-11-13 also
predate the current rules. Their numbers do not apply here. They remain in git history and in
`docs/pilots/`.
