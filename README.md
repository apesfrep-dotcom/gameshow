# Family Game Show

A browser game show: the TV runs the show, players use their phones as controllers, the host runs it from a phone.
Six rounds: Price Guess, Family Survey, Majority Rules, Spin & Solve, Family Trivia, Case Finale.

No accounts, no server to run. Phones and the TV exchange messages through a free public MQTT relay over secure WebSockets (works on any Wi-Fi or cellular network). The TV fails over to a second relay if the first is down.
Game content (prizes, photos, questionnaire answers) is stored in the browser of the device you edit on,
**not** in this repository.

## Pages
- `tv.html` – open on the TV computer. Shows the join QR and a one-time host QR (press **H** to show it again, **F** for full screen).
- `play.html` – players (reached by the QR).
- `host.html` – host panel (reached by the host QR).
- `edit.html` – content editor: prizes + photos, paste the Google Form responses sheet, surveys, puzzles, trivia, cases.

## Game night checklist
2. Open `tv.html` on the TV, click once (enables sound + full screen).
3. Scan the host QR with the host phone. Players scan the join QR.
4. Content edited on the host phone: Host panel → Setup → "Send this phone's content to the TV".

## Local testing
Add `?local` to every URL to use BroadcastChannel between tabs in one browser, or `?broker=ws://localhost:8883/mqtt` to use your own MQTT broker.
