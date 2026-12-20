# Parlay Hub V2

**Live: https://parlay-hub-v2.vercel.app**

The weekly league parlay for **Arch White**. Each week the top 8 scorers each file one leg, and last place books the bet.

## What's new vs V1

- **No typing odds.** You tap a line (spread, moneyline or total) from DraftKings' live board and the price is saved when you tap. Props and anything else can still go in as a custom leg.
- **No logins.** Every open spot on the slip has an **+ Add leg** button. Your phone remembers which team you are after your first leg.
- **Guardrails:**
  - Only the top 8 can file.
  - Two teams can't take the same preset line or opposite sides of one game.
  - Only the current week is open (the commish can edit any week).
  - Legs can be added or changed any time during the week. Once every game of the week is final they're locked for good and graded (game lines right away, typed-in legs Tuesday morning). Placing the bet is handled by the league.
- **One tap to place.** "Open slip in DraftKings" loads every board leg into the bet slip. The booker then logs the ticket odds and, if it hits, the payout.
- **Auto-grading.** Preset lines (spreads, moneylines, totals) grade themselves from ESPN final scores. Typed-in legs are graded once a week (Tuesday morning) by a scheduled Claude session: it reads each leg ("ARSB TD", "Mason Rudolph 175+", "Pollard"), checks the real box score, and saves the result with how it read the leg and the deciding stat. Anything unclear stays with the commish. It uses `GET /api/grader/pending` and `POST /api/grader/grade` (commish PIN in `x-commish-pin`). Setting `ANTHROPIC_API_KEY` in Vercel would instead let the app do this itself.
- **Live sweat.** During games each leg shows the score and whether it's covering. The page refreshes every minute.
- **Playoff race.** Exact scenarios, no guessing. The app checks every possible outcome of the remaining games and shows each team's status (clinched, win and in, needs help, eliminated) and the results they need ("Win and in. Lose and you need early bird to beat Gibbs"). It also has a rooting guide, the stakes of each game this week, a live "if scores hold" view, and the bracket as it stands.
- **League tiebreakers.** Record first. Teams tied on record (2 or more) are ordered by their record against each other, re-applied as the group splits. If that's a loop, points for decides. Sleeper's own bracket breaks ties on points for, so the page flags any team Sleeper would seed differently.
- **Stats.** Everything from V1 plus near misses, a booker ledger (who has paid what), longest streaks and slip history.
- **All V1 history kept.** Every week, leg and grade from V1 is in `data/v1/` and loads automatically. Tests check that V2 reproduces V1's records, hit %, average odds, $5 value, ROI, streaks and slip killers exactly.

### Where V2 differs from V1's numbers (on purpose)

- **Qualified and booked counts:** V1 counted weeks 14–18 before they happened (all-zero standings). V2 counts only real weeks.
- **Busted slips:** a slip is busted as soon as any leg loses. V1 waited for every leg to be graded, so weeks 6 and 13 never counted. V2 counts 13 busted slips where V1 counted 11.
- **Week 3:** a 9th leg filed by a team outside the top 8 is kept but marked "not counted".
- **Week 12:** x - Worms never filed a leg. V2 shows that as a missed leg rather than a loss.

## Deploy

Already deployed: the Vercel project `parlay-hub-v2` is linked to this repo, so every push to `main` goes live automatically. The steps below are for setting it up from scratch.

### From scratch (about 10 minutes, free)

1. **Vercel:** go to vercel.com → Add New → Project → import this GitHub repo → Deploy.
2. **Storage:** in the Vercel project, go to **Storage → Create → Upstash (Redis)**, use the free plan, and connect it to this project. That adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
3. **Environment variables** (Project → Settings → Environment Variables):

   | Name | Value | Needed? |
   |---|---|---|
   | `COMMISH_PIN` | any PIN you like | yes, unlocks grading, lock and import |
   | `SESSION_SECRET` | any long random string | recommended |
   | `V1_URL` | `https://arch-white-parlay-hub-git-main-j-frohocks-projects.vercel.app` | for the cutover |
   | `SLEEPER_LEAGUE_ID` | `1375691402993729536` | optional (this is the default) |
   | `COMMISH_USER_ID` | Sleeper user id of whoever books week 1 | optional (defaults to JFro1) |
   | `STAKE` | `5` | optional (dollars per parlay; default 5) |

4. **Redeploy** (Deployments → ⋯ → Redeploy) so the new variables take effect.
5. Open the site. The V1 history imports itself on the first visit.

### Switching over from V1

When you're ready to move everyone over, open **Commish**, enter the PIN and hit **Pull latest from V1 site**. That copies any legs or grades added in V1 since the backup. Weeks already started in V2 are never overwritten. Then share the new link.

## Weekly rhythm

| When | What happens |
|---|---|
| Tuesday, once Monday night is final | Standings lock and the slip opens. The top 8 tap **+ Add leg**. |
| Once everything's filed | Last place taps **Open slip in DraftKings**, places it, then **Mark placed**. |
| During games | Live scores and covering / not covering on every leg. |
| After games | Board legs grade themselves. The commish grades custom legs from **Commish → Needs grading**. |

## Notes and limits

- Odds come from ESPN's free scoreboard feed, which carries DraftKings lines for spreads, moneylines and totals. No API key needed. Props aren't on that feed, so they go in as custom legs.
- The one-tap DraftKings link puts several outcome ids in one URL. Test it the first time you place a slip. If it only loads some legs, use the per-leg links under it.
- With no logins, anyone with the link can file or change a leg for any top-8 team until kickoff. Each leg shows "filed by …" when someone files for a team that isn't theirs.

## Develop

```bash
npm install
npm run dev      # http://localhost:3000, data saved to .data/db.json
npm test         # V1-import, grading, rules and playoff-sim tests
```
