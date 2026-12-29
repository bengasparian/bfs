# Waiting for Ben

Things only you can do. The site works without them; each one says what it adds.

## 1. Publish the database rules
**Why:** the games and the community are gone, so the new rules close the parts of the database they used. Until you publish them, the old, wider rules stay in force.

1. Open console.firebase.google.com and click the BFS project.
2. In the left menu open **Firestore Database**, then the **Rules** tab at the top.
3. On GitHub, open `firestore.rules` in the bfs repository and press the copy button above the file (two squares).
4. Back in Firebase, click inside the rules box, select everything (Ctrl+A, or Cmd+A on a Mac), and paste.
5. Press **Publish**. It takes effect in about a minute.

## 2. Update the timer (this is what makes news fast)
**Why:** the timer now looks at ESPN every 5 minutes and starts the news job when something has come out. Without it, GitHub's own schedule does it, and that often runs late.
The Live Desk (finals and single reports, in under a minute) doesn't depend on this.

1. Open dash.cloudflare.com, then **Workers & Pages**, and click the worker (`bff-timer`).
2. Press **Edit code**. Select everything in the editor and delete it.
3. On GitHub, open `timer/worker.js` in the bfs repository, press the copy button, and paste it into the editor.
4. Press **Deploy**.
5. Go back to the worker, open **Settings**, then **Triggers** (it may say **Trigger Events**). Add a cron trigger: `*/5 * * * *`
6. Delete the old one, `0,20,40 * * * *`. If both stay, the hourly jobs start twice.
7. Leave the secret `GH_TOKEN` as it is.

To check it: after ten minutes, the repository's **Actions** tab should show runs of "Breaking news".

## 3. Check that the site's Firebase key only works from the site
**Why:** a web page has to carry this key, so everybody can see it. That is normal, but it should be limited to your own address. I can't see that setting.

1. Go to console.cloud.google.com, pick the BFS project, then **APIs & Services**, then **Credentials**.
2. Open the browser key. Under **Application restrictions** choose **Websites**.
3. Add `https://bengasparian.github.io/*` and press **Save**.

## Optional: clear out what the old features stored
In Firestore Database > Data, the collections the community and the games used (posts, matches, usernames and so on) can be deleted. This can't be undone. Leave `users`: it holds
people's saved leagues and favorites.
