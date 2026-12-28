// bfs-timer: starts BFS's GitHub jobs on time. (GitHub's own schedule runs jobs "when it has room", so on a busy day
// runs come late or get skipped; this free Cloudflare Worker asks GitHub to start each job at a set time instead.)
// Setup (Cloudflare dashboard): Workers & Pages > Create > Start with Hello World, name it bfs-timer, paste this code,
// Deploy. Settings > Variables and Secrets > Add > type Secret, name GH_TOKEN (BFS's worker is bff-timer), value: a GitHub fine-grained token
// for the repository bengasparian/bfs with "Actions: Read and write" (nothing else). Settings > Triggers > Cron Triggers >
// add "*/5 * * * *" (and delete the old "0,20,40 * * * *"). The hourly jobs are staggered so they never wait on each other:
//   :00 every hour    sports.yml   (scores, power ratings, fantasy, UFC, boxing, stories for every sport)
//   :20 every hour    scores.yml   (NFL final scores, box scores, news, betting lines)
//   :40 every 3 hours update.yml   (the NFL fantasy engine and the page itself)
//   every 5 minutes   breaking.yml (the news desk), but only when ESPN has put out a story in the last few minutes, and every 30 minutes regardless
const REPO = 'bengasparian/bfs';
const NEWS = ['football/nfl', 'basketball/nba', 'hockey/nhl', 'baseball/mlb', 'football/college-football', 'basketball/mens-college-basketball'];
function jobsFor(d) {
  const m = Math.floor(d.getUTCMinutes() / 5) * 5, h = d.getUTCHours();
  return m === 0 ? ['sports.yml'] : m === 20 ? ['scores.yml'] : m === 40 && h % 3 === 0 ? ['update.yml'] : [];
}
async function fresh(now) {      // did ESPN publish anything since the last look?
  const L = await Promise.all(NEWS.map(async s => {
    try {
      const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${s}/news?limit=10`);
      return ((await r.json()).articles || []).some(a => a.type !== 'Media' && now - new Date(a.published) < 6 * 60000);
    } catch (e) { return false; }
  }));
  return L.some(Boolean);
}
async function start(env, file) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${file}/dispatches`, {
    method: 'POST', body: JSON.stringify({ ref: 'main' }),
    headers: { Authorization: `Bearer ${env.GH_TOKEN || env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'bfs-timer' } });
  return `${file}: ${r.status === 204 ? 'started' : 'GitHub said ' + r.status + ' ' + (await r.text()).slice(0, 120)}`;
}
export default {
  async scheduled(ev, env, ctx) {
    if (!env.GH_TOKEN && !env.GITHUB_TOKEN) { console.log('bfs-timer: add the GH_TOKEN secret'); return; }
    const d = new Date(ev.scheduledTime), jobs = jobsFor(d);
    if (d.getUTCMinutes() % 30 < 5 || await fresh(+d)) jobs.push('breaking.yml');
    for (const f of jobs) console.log(await start(env, f));
  },
  async fetch() {
    return new Response('bfs-timer: alive. It starts BFS jobs on schedule; nothing to see here.', { headers: { 'content-type': 'text/plain' } });
  }
};
