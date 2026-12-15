# Rookie pick table

The Future tab on every Data Digger page values a draft pick by drawing from real past rookie picks near that slot, pooled from League of Champions, League of Titans and Flex Luger. Each past pick carries what it produced in its first five seasons, as started points per week over that league's average starter (1.0 = an average starter).

`fit.js` rebuilds that table from each league's cached MFL history (`build/mfl-part.json`) and can patch it into `analytics.js`:

    node fit.js <loc build dir> <titan build dir> <flex build dir> --patch <path to analytics.js>

Rerun it once a season, after the cached seasons gain a new year, then copy the patched `analytics.js` into every league's build files.
