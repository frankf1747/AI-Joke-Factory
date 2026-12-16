# Three customer topics (50 / 30 / 20)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Customers stop being identical. Each one wants one of three topics: 5 of every 10 want the first, 3 the second, 2 the third.

**Why:** Today every customer wants the same topic, so one lucky joke can sell to all of them for the whole round, while a joke on any other topic loses a point with everyone. With three topics, more jokes find a buyer and one topic reaches only its own share of customers.

**Decided by Frank (16 Dec):**
- Split the *customers*, not the score. A topic match is still worth 1 point of 6.
- Marketing sees a green Topic box when a joke matches *any* of the three, with nothing saying which is biggest.

**Architecture:** The ideal profile keeps its shape. Its Topic holds up to three topics in order, joined the way a joke's two topics already are: `"Work|Animals|Food"`. Each customer row stores the topic that customer wants. A joke is graded once, as now; at shopping time the topic point counts only for customers who want that topic.

**Tech stack:** Go (gin, pgx, goose), React 19 + TypeScript, vitest.

---

## The rules, exactly

| Rule | Value |
|---|---|
| Who wants what | Arrival 1, 2, 3 … follows a fixed pattern of ten: `1 2 1 3 1 2 1 2 1 3`. Every ten customers are exactly 5 / 3 / 2, spread out in time, and two servers creating the same arrival always agree. |
| A customer's fit for a joke | The joke's stored fit, minus its topic point if the joke is not about this customer's topic. |
| A joke with two topics | Matches customers of either one. |
| A joke on none of the three | No topic point, but it still sells to anyone if it scores 4 without it. |
| Everything else | Unchanged for every customer: length, humor style, complexity, wordplay, title fit, threshold, budget, arrival rate. |
| A profile with one topic | Every customer wants it, as today. This keeps rounds already stored, and an older web page, working. |
| Two topics | Refused: the shares are defined for three. |
| Classic rounds | Customers get no topic of their own. No screen offers Classic. |

**Not guaranteed:** 50/30/20 is the split of customers. Sales follow only as far as teams publish jokes on those topics. The Debrief shows both side by side.

## Everything this touches

| Place | Today | Change |
|---|---|---|
| Setup, hidden ideal joke | One Topic choice | Three, labelled 50%, 30%, 20%. Choosing a topic already used swaps the two, so there are never duplicates. |
| Pick random customer | One random topic | Three different ones, never "Other" |
| Use defaults | Work | Work, Animals, Food |
| Round 2's automatic customer | Never Round 1's topic | Three topics, none of Round 1's three |
| Practice's customer | Never Round 1's topic | Same rule as Round 2, so nothing is given away |
| Customer creation | Threshold and budget | Also a topic |
| Shopping | One fit for everyone | Fit per customer |
| Grading | Topic point if it is the topic | Topic point if it is any of the three. Still one AI call per batch. |
| Marketing's feedback | Green Topic on a match | Green for any of the three (no screen change), and the tip says customers differ |
| Tour and waiting room | "what they like" | Say customers don't all want the same topic |
| AI's example ideal joke | Written to the profile | Written for the 50% topic |
| Debrief, What customers wanted | One topic | The three topics: share of customers, jokes published, share of sales |
| Compare | `topic: Work` | `Work 50%, Animals 30%, Food 20%` |
| In-app guide, instructor guide, backend README | One ideal | Updated, with deploy steps |
| Bots and pilots | Default ideal | Keep a one-topic `PILOT_IDEAL`, so old pilots still mean what they say |

**Privacy check:** no student endpoint may carry a customer's topic or the profile. The new endpoint sits under `/v1/instructor`.

---

### Task 1: Scoring rules (backend)

**Files:** Modify `src/core/domain/scoring/{dimensions,fit}.go`. Create `src/core/domain/scoring/customer_topic.go`. Tests alongside.

**Produces:** `IdealTopics(ideal string) []string`, `IsValidIdeal(dim, cat) bool`, `CustomerTopic(ideal string, n int) string`, `FitFor(trueFit, topicFit float64, jokeTopics, customerTopic string) float64`, `TopicShares`.

- [ ] **Step 1: failing tests** in `customer_topic_test.go`:

```go
func TestCustomerTopicSharesPerTen(t *testing.T) {
	for start := 1; start <= 91; start += 10 {
		got := map[string]int{}
		for n := start; n < start+10; n++ {
			got[CustomerTopic("Work|Animals|Food", n)]++
		}
		if got["Work"] != 5 || got["Animals"] != 3 || got["Food"] != 2 {
			t.Fatalf("arrivals from %d: %v", start, got)
		}
	}
	if CustomerTopic("Work", 1) != "" {
		t.Fatal("with one topic every customer wants it: no topic of their own")
	}
}

func TestFitFor(t *testing.T) {
	// 3.5 on everything else, plus the topic point.
	for _, c := range []struct{ joke, wants string; want float64 }{
		{"Work", "Work", 4.5}, {"Work", "Food", 3.5},
		{"Animals|Work", "Animals", 4.5}, {"Work", "", 4.5},
	} {
		if got := FitFor(4.5, 1, c.joke, c.wants); got != c.want {
			t.Errorf("joke %s, customer wants %q: %v, want %v", c.joke, c.wants, got, c.want)
		}
	}
	if got := FitFor(4, 0, "Travel", "Work"); got != 4 {
		t.Errorf("a joke on no wanted topic keeps its fit, got %v", got)
	}
}
```

Plus: `DimFit(Topic, "Work|Animals|Food", "Food") == 1`, `"Travel" == 0`; `ValidateIdealProfile` takes one or three distinct topics and refuses two, four, a repeat, or an unknown one.

- [ ] **Step 2:** run `go test ./src/core/domain/scoring/`, expect undefined functions.
- [ ] **Step 3: implement**

```go
// TopicShares is how many of every ten customers want each of the three topics.
var TopicShares = []int{5, 3, 2}

// topicOrder deals TopicShares out over ten arrivals, spread so that no topic bunches up.
var topicOrder = [10]int{0, 1, 0, 2, 0, 1, 0, 1, 0, 2}

func CustomerTopic(ideal string, n int) string {
	topics := IdealTopics(ideal)
	if len(topics) != len(TopicShares) || n < 1 {
		return ""
	}
	return topics[topicOrder[(n-1)%len(topicOrder)]]
}

func FitFor(trueFit, topicFit float64, jokeTopics, customerTopic string) float64 {
	if customerTopic == "" || slices.Contains(SplitTopics(jokeTopics), customerTopic) {
		return trueFit
	}
	return trueFit - topicFit
}
```

`categoricalFit` returns 1 when any ideal category is one of the joke's.

- [ ] **Step 4:** tests pass.

### Task 2: Customers store a topic and shop with it (backend)

**Files:** Create `src/infra/db/migrations/0013_customer_topics.sql`. Modify `src/core/domain/entities.go` (`AICustomer.Topic`), `src/core/ports/repositories.go` (`CandidateJoke.Topics`, `.TopicFit`), `src/core/usecase/aicustomer.go`, `src/infra/repo/postgres/aicustomer_repo.go`, `src/core/usecase/testutil/memstore.go`. Test: `src/core/usecase/customer_topics_test.go` and a postgres integration test.

```sql
-- +goose Up
ALTER TABLE ai_customers ADD COLUMN topic TEXT NOT NULL DEFAULT '';
-- +goose Down
ALTER TABLE ai_customers DROP COLUMN topic;
```

- [ ] **Step 1: failing tests:** 100 steady arrivals split 50/30/20; the same arrival numbers get the same topics on a second call; a Work joke at 3.5 + 1 sells only to customers who want Work; a joke at 4 without the topic sells to all; a one-topic round behaves as before; Classic customers have no topic.
- [ ] **Step 2: implement.** `createDueArrivals` and `GenerateCustomers` read the round's profile and set `Topic: scoring.CustomerTopic(ideal, seq)` for Lean rounds. `serveOne` copies each candidate with `TrueFit = scoring.FitFor(...)` before the threshold check, so the weighted pick uses the customer's own fit too.
- [ ] **Step 3:** the two shelf queries join `joke_dim_fit` and `joke_dimension_values` on `dimension = 'TOPIC'`; inserts and the claim carry `topic`.
- [ ] **Step 4:** unit and integration tests pass.

### Task 3: Topic demand for the Debrief, and the example joke (backend)

**Files:** Create `src/core/usecase/topic_demand.go` and test. Modify ports, postgres repo, memstore, `handler/instructor.go`, `server.go`, `ideal_example.go`, `README.md`.

`GET /v1/instructor/rounds/:round_id/topic-demand`:

```json
{"round_id":1,"customers":120,"sales":190,
 "topics":[{"topic":"Work","share":50,"customers":60,"jokes":31,"sales":92}],
 "other":{"jokes":40,"sales":21}}
```

- `customers`: those who have arrived and shopped.
- `jokes`: published jokes about the topic. A joke about two of them counts in both.
- `sales`: each sale counts once, for the buyer's topic if the joke is about it, else the joke's first wanted topic, else `other`. So topic sales plus other always equal `sales`.

- [ ] Failing test for the attribution and the sum, then implement; route test: 401 without an instructor.
- [ ] `IdealExampleService` writes and grades for the first topic only, with a test on the profile handed to the writer.
- [ ] README: deploy notes for 0012 and 0013.
- [ ] `make lint`, all tests, commit.

### Task 4: Topic rules (frontend)

**Files:** Modify `config/dimensions.ts`, `services/randomProfile.ts`, `services/roundConfig.ts`, `components/IdealProfilePicker.tsx` (`isCompleteProfile`), and the pilots and demo that need `PILOT_IDEAL`.

- [ ] `TOPIC_SHARES = [50, 30, 20]`, `idealTopics`, `joinIdealTopics`, `isValidIdeal`, `idealText`; `dimFit` matches any ideal topic; default Topic `Work|Animals|Food`; `PILOT_IDEAL` is the default with Topic `Work`. Port Task 1's Go cases into the parity test.
- [ ] Random customer draws three different topics; Round 2 and practice draw three, none of Round 1's.
- [ ] A round not yet started that still holds one topic (set before this change) is filled up to three from the defaults, so Setup shows exactly what Start will send. A started round shows what it ran with.

### Task 5: Screens (frontend)

**Files:** Modify `components/IdealProfilePicker.tsx`, `components/debrief/CustomerReveal.tsx`, `components/instructor/compare/SettingsTable.tsx`, `components/instructor/IdealExampleCard.tsx`, `components/Tutorial.tsx`, `config/dimensionGuide.ts`, `services/tour/tourSteps.ts`, `views/WaitingRoom.tsx`, `services/instructorService.ts`, `types/api.ts`. Create `components/debrief/TopicDemand.tsx`.

- [ ] Setup: rows "Topic, 50%", "Topic, 30%", "Topic, 20%", and one line: "Each customer wants one of the three topics. Out of every 10, 5 want the first, 3 the second and 2 the third."
- [ ] Debrief: a small table per round (topic, customers, jokes published, sales), then the other criteria as now. If the numbers cannot be read, the topics still show.
- [ ] Wording for students says customers differ, and never names the topics, how many there are, or the shares.
- [ ] Tests for each, plus a test that no student-facing text contains the shares.

### Task 6: Prove it, then stop

- [ ] All tests, types, lint and builds in both repos, and the backend integration tests.
- [ ] Docs: `docs/lean-market-mode.md` sections 1, 4, 5 and 6.
- [ ] A full local class in real browsers. Check: Setup's three topics save and survive a reload; customers in the database are 50/30/20; no customer bought a joke below their own fit; Round 2 and practice share no topic with Round 1; Marketing's green Topic for a third-topic joke; the Debrief table adds up to the database; a one-topic round still plays.
- [ ] Commit. Do not push or deploy: ask Frank first. Deploy order is migrations 0012 and 0013, backend, website, Reset Game.
