# Rookie pick table

The Future tab on every Data Digger page values a draft pick by drawing from real past rookie picks near that slot, pooled from League of Champions, League of Titans and Flex Luger. Each past pick carries what it produced in its first five seasons, as started points per week over that league's average starter (1.0 = an average starter).

`fit.js` rebuilds that table from each league's cached MFL history (`build/mfl-part.json`) and can patch it into `analytics.js`:

    node fit.js <loc build dir> <titan build dir> <flex build dir> --patch <path to analytics.js>

Rerun it once a season, after the cached seasons gain a new year, then copy the patched `analytics.js` into every league's build files.

## Monthly checks

`check.js` tests the Future tab's two curves out of sample on the newest completed season in the cached history:

    node check.js <loc build dir> <titan build dir> <flex build dir>

It prints one JSON line. `rookie` compares what the rookie table, built without that season, predicted for past picks with what they did. `players` compares the Future tab's age curve (and the trade grades' curve, for reference) with what players actually scored, by position and age. `flags` lists any group with enough players that was missed badly (rookie groups by 0.2 of an average starter, age groups by 15%).

`ages.js` fits a candidate age curve from the cached history. Use `--before <season>` to fit without that season, then compare its misses on that season with the current curve's. Only switch curves when the fitted one does better out of sample; on 2025 it did not (2.92 vs 2.93 points per player), so the Future tab still uses its hand-set curve.
