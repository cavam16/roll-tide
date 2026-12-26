# Roll Tide Cavanaugh

An iPad app for an Alabama fan who records the games. Plain HTML, CSS and JavaScript: no build step, no accounts.

- **Watch**: match the clock on the TV to the big button, tap, and see the plays you just watched. Nothing moves on its own. With nothing to watch, it leads with a famous play a day; the list and its YouTube videos are in `plays.js`.
- **Today, Team, News**: hidden scores until he's seen the game, then stats, highlights, roster, schedule, SEC, the playoff, and Alabama players in the NFL.
- **Today in Bama history** (on Today): `data/history.json` has wins before 1999, birthdays and big moments by month and day; wins since then come from `data/games.json`. A day with nothing of its own borrows from three days either side and says "This week". It needs no upkeep.
- **Play**: Deep Ball, a daily game with a shareable card.
- **Sideline** (on the other device): leave a message on a play. It stays sealed until his recording gets there.

## Put it online

1. Push this folder to a **public** GitHub repository, hidden files included (`.github` and `.nojekyll`). In the repository's Settings → Pages, choose "Deploy from a branch", `main`, `/ (root)`, and Save. A few minutes later the same page shows the address, `https://YOU.github.io/REPOSITORY/`.
2. Under Actions, choose **News**, then "Run workflow". After that it runs every hour and saves headlines and podcasts to a branch called `news`. Without it, News shows ESPN only.

## Connect the two devices (about five minutes, free)

1. At console.firebase.google.com, create a project (no Analytics, no billing plan), then Build → **Realtime Database**, not Firestore. Start it in locked mode.
2. On its Rules tab, replace everything with this and tap Publish:
   ```json
   { "rules": { "family": { "$code": { ".read": "$code.length === 12", ".write": "$code.length === 12" } } } }
   ```
3. The Data tab shows the address, like `https://something-default-rtdb.firebaseio.com`. Put it between the quotes in `config.js` (on github.com: open the file, tap the pencil, then Commit).
4. Open the app again on each device. Settings should say "The shared database is connected." Until it does, messages wait on the device and nothing is lost.

Anyone who has the family code can read and write your messages, so share it only between the two of you. It never goes in this repository.

## Portal and recruiting

The Roster tab reads `roster.json`, which the same hourly job builds from College Football Data. Get a free key at collegefootballdata.com, then in the repository open Settings, Secrets and variables, Actions, and add it as `CFBD_KEY`. Never put it in a file. Each fall, add the new portal dates to `WINDOWS` in `tools/roster.mjs`.

## On each device

Open the site in Safari, then Share → Add to Home Screen, and open it from there. Dad's link can end in `#for=dad&from=Mike` to fill in the names. Type the family code by hand. iPadOS 18.4 or later keeps the screen awake during a game.

## The gift

Set the iPad up yourself (role "Records games", names, family code). It then shows a wrapped gift and stays wrapped, even if it restarts, until someone taps it. To try it first, open it, then use Settings, "Wrap the gift up again". In the first ten days that also clears whatever was tapped while trying it, on both devices.

After "Finish setup" it asks for the opening song. Choose the file you bought: it is timed by itself if it is the 4:52 album version, and it always plays from the first note. It also plays for about twenty seconds after a Deep Ball win, starting on "Thunder!". Then tap "Wrap the gift". Each device needs its own copy of the file: choosing it on a phone does nothing for the iPad. The file stays on that iPad: it is not in this repository and is never uploaded, so do this in the app opened from the Home Screen, not in Safari. With no song, the gift opens to stand-in thunder and drums (`song.js`). The pictures follow the music's clock (`show.js`).

The letter is locked with the family code. To change it, edit your copy outside this repository and run `node tools/letter.mjs <letter.txt> <family code file>`.

The trip countdown on Today is locked the same way: a text file holding `{"date":"YYYY-MM-DD","opp":"…","place":"…"}`, then `node tools/letter.mjs <trip.txt> <family code file> trip`. The card goes away by itself the day after.

## Check it

After changing any file, run `node tools/version.mjs`. The app opens from the copy saved on the device, and that stamp is how it learns there is a new one. It downloads the new version in the background and switches to it by itself when nothing is going on. (`config.js` and the letter are noticed without it.)

`node test.js` checks the order of plays, the score, and that no button ever shows a play too early. It also accepts saved ESPN game files.

Not affiliated with the University of Alabama, ESPN, or the publications it links to. Game data comes from ESPN's public feed, which has no guarantee. Fonts: Inter and Archivo, under the Open Font License.
