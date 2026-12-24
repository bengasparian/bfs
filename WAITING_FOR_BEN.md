# Waiting for Ben

Things only you can do. Nothing here stops the rest of the site from working.

## 1. Look at the new players, then say what to change
**Why:** you said you would tell me what needs changing. These are matters of taste, so your eye decides.

- [ ] Play two minutes of each game and note anything that still looks wrong: which game, and what the player was doing.
- [ ] Look at the before and after pictures in the `before_after` folder (they are only on your computer).

## 2. Publish the database rules (after the site is published)
**Why:** boxing and baseball online, and the slimmer records, need the current `firestore.rules`. I didn't change that file in this
round, but the version from the fourth round had to be published once more, and I can't see whether you already did it.
If you did, skip this.

1. Go to the Firebase console and open the BFS project.
2. Open **Firestore Database**, then **Rules**.
3. Open `firestore.rules` in this folder, copy all of it, and paste it over what is there.
4. Press **Publish**.

## 3. Test this on your phone
**Why:** every phone number I have is from this computer pretending to be a phone. A real one can be faster or slower.

After publishing, open the site on your phone. To try it before that, run step 1 above, connect the phone to the same Wi-Fi, find this
computer's address (Windows Settings > Network & internet > your Wi-Fi > IPv4 address) and open `http://THAT-ADDRESS:8790/local.html`
on the phone. You already let Python through the firewall for private networks, so it should open right away at home.

- [ ] Home page: do the words and scores show up before the 3D? Does scrolling stay smooth?
- [ ] Football, hoops, hockey, soccer, baseball, boxing: play two minutes of each. Does any of them stutter?
- [ ] The busiest moments: a full football play, a crowded hockey net, a knockdown.
- [ ] Flick on the right half of the screen for a skill move, and push your thumb past the ring to sprint. Is it easy, or does it happen by accident?
- [ ] Play one game for ten minutes. Does it slow down, or does the phone get hot?
- [ ] Turn the phone sideways in a game. Can you reach every button?
- [ ] Press pause, leave the app, and come back. Is the game still paused?

Tell me the phone's model and which game stuttered, and I can look at that one.

## 4. Test your real controller
**Why:** I tested with a pretend controller only. A real one can report its buttons differently.

- [ ] Plug it in (or connect Bluetooth) and press any button on the site. Do small button hints appear?
- [ ] Move around the pages with the stick or D-pad, and open one with A (Cross).
- [ ] Flick the right stick in each game: that is a skill move (a punch in boxing). Is it quick enough?
- [ ] In each game: does every button do what the hint says? Do the hints match your controller (Xbox or PlayStation)?
- [ ] Let go of the stick. Does the player stand still, without drifting?
- [ ] Does it shake on a hit or a goal?
- [ ] Unplug it in the middle of a game. The game should pause.
- [ ] Pause > Controller: change one button, play, then set it back.

## 5. Choices I made for you
**Why:** these are matters of taste. Everything works as it is; tell me any you want changed.

- [ ] Keys for the new moves: I J K L are flicks, Q is sprint, F is the body button (lean, shield, contain, clinch, bunt).
- [ ] Skill moves and sprinting use up breath, so nobody can do them without end.
- [ ] A move works best when it is timed against the other player.
- [ ] Clinches and loaded punches in boxing, and sending runners in baseball, are off online for now, so both players always see the same thing.
- [ ] I tried the Rapier physics engine you allowed. It was not better than our own and adds 1.6 MB to download, so I left it out.
- [ ] The top story is a dark, floodlit panel with the sport's ball, puck, glove or trophy. It replaced the chart that used to sit there (the chart is still in the story).
- [ ] UFC gets the trophy, because BFS has no belt.
- [ ] Page titles stand on a small lit stage. On the Scores pages it is slim, so games stay near the top.
- [ ] My Player shows your own player in 3D.
- [ ] Outdoor games pick day, dusk or night by chance.
- [ ] The corner button in games is now Pause. Sound is inside it.
- [ ] Switching to another window pauses a game against the computer.
- [ ] The "Read the story" button is white with dark text.
- [ ] The wall behind home plate says BFS BASEBALL.
- [ ] Controller buttons: see Pause > Controller. You can change any of them.

## 6. Check that the site's Firebase key only works from the site
**Why:** a web page has to carry this key, so everybody can see it. That is normal, but it should be limited to your own address. I can't see that setting.

1. Go to console.cloud.google.com, pick the BFS project, then **APIs & Services**, then **Credentials**.
2. Open the browser key. Under **Application restrictions** choose **Websites**.
3. Add `https://bengasparian.github.io/*` and `http://localhost:8790/*`, and press **Save**.

## 7. Questions only you can answer
**Why:** each one goes against something written down earlier, or is about the look of the site. Nothing breaks if you leave them.

- [ ] The baseball club still counts "coins", and your rule is no points. Keep them as the club's money, or take them out?
- [ ] The draft guide shows a "mkt" label for the public draft position. Keep it, or write "public"?
- [ ] Some headlines come from Yahoo Sports. They are credited by name. Is that how you want it?

## Optional: a second free body sculpt from blender.org

What: Blender Studio's free "Human Base Meshes" bundle (public domain, CC0). blender.org does not allow automatic downloads, so I could not fetch it, and I did not try to get around that.

Why: it is a second well-sculpted body to compare with the one the new players are built on. The work does not depend on it.

How: open blender.org in your browser, go to Download, then Demo Files, find "Human Base Meshes" under Asset Bundles, download the zip and leave it in your Downloads folder. Then tell me it is there.
