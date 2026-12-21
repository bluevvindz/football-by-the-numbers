# Lucky or Good

Football records, stress-tested. A self-updating site at https://football.secondorderdata.com that checks which NFL records are real, which stats carry over, who adds the most points, and how often a simple, publicly graded model picks the winner.

A [Second Order Data](https://secondorderdata.com) project. Not affiliated with the NFL or any team.

## How it runs

`python -m fbn run` downloads nflverse releases, recomputes everything, runs the publish gate (`fbn/checks.py`), and writes `data/public/v1/{site,wp,predictions,status}.json`. The pipeline workflow commits that to the `data` branch only when the gate and every claim guard (`site/src/lib/claims.js`) pass, then the site workflow builds the static site (`site/scripts/build.mjs`) and deploys it to GitHub Pages. A heartbeat workflow starts one run a day (11:00 UTC target, with retries) without keeping a runner waiting.

Local run:

```
pip install -r requirements.txt
FBN_DATA_DIR=/tmp/fbn/data FBN_PRIVATE_DIR=/tmp/fbn/private python -m fbn run
cd site && FBN_DATA_DIR=/tmp/fbn/data node scripts/build.mjs
```

## Data and licenses

Play-by-play, schedules, scores and player IDs: [nflverse](https://github.com/nflverse/nflverse-data) (CC BY 4.0). Play types: FTN Data via nflverse (CC BY-SA 4.0). Referee assignments: NFL game reports via nflverse. Kickoff weather: [Open-Meteo](https://open-meteo.com) (CC BY 4.0), the hourly reading for the stadium's area at kickoff. Not used: the schedule file's referee, roof, surface, temperature and wind columns, its betting lines (spread, total, moneylines; blanked in `fbn/compute.py`, switch `LINES`) and its Pro-Football-Reference ids (upstream undocumented; the spread and total columns arrived with the PFR game-info fields), and contract data (reuse terms unconfirmed). Raw tables stay in a private cache; only derived numbers are published. Code: MIT.
