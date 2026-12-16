// Draws the three pictures of the profile README (numbers, contribution calendar, languages) from the
// GitHub API, in the black and white look of the Trueware site.
import { writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const LOGIN = process.env.LOGIN || 'yanghyperx';
const TOKEN = process.env.METRICS_TOKEN || process.env.GITHUB_TOKEN;
const FONT = `font-family="Inter,'Segoe UI',system-ui,-apple-system,Arial,sans-serif"`;
const fmt = (n) => n.toLocaleString('pt-BR');

async function gql(query, variables = {}) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'user-agent': 'yanghyperx-stats', 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (!r.ok || j.errors) throw new Error(`GitHub API ${r.status} ${JSON.stringify(j.errors || j)}`); // keep the old pictures
  return j.data;
}

// Days in a row with at least one contribution. Today may still be empty, so the current run may end yesterday.
export function streaks(days) {
  let best = 0, run = 0;
  for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; best = Math.max(best, run); }
  let cur = 0, i = days.length - 1;
  if (i >= 0 && days[i].contributionCount === 0) i--;
  for (; i >= 0 && days[i].contributionCount > 0; i--) cur++;
  return { cur, best };
}
assert.deepEqual(streaks([1, 1, 0, 1, 1, 1, 0].map((c) => ({ contributionCount: c }))), { cur: 3, best: 3 });
assert.deepEqual(streaks([1, 0, 1, 1].map((c) => ({ contributionCount: c }))), { cur: 2, best: 2 });

// Bytes of code per language over every repository, largest first, the tail folded into "Outras".
export function languages(repos, keep = 6) {
  const size = new Map();
  for (const r of repos) for (const e of r.languages.edges) size.set(e.node.name, (size.get(e.node.name) || 0) + e.size);
  const all = [...size].sort((a, b) => b[1] - a[1]);
  const total = all.reduce((n, [, s]) => n + s, 0) || 1;
  const top = all.slice(0, keep).map(([name, s]) => ({ name, pct: (s / total) * 100 }));
  const rest = all.slice(keep).reduce((n, [, s]) => n + s, 0);
  if (rest) top.push({ name: 'Outras', pct: (rest / total) * 100 });
  return top;
}
assert.deepEqual(languages([{ languages: { edges: [{ size: 3, node: { name: 'A' } }, { size: 1, node: { name: 'B' } }] } }], 1), [{ name: 'A', pct: 75 }, { name: 'Outras', pct: 25 }]);

const card = (w, h) => `<rect width="${w}" height="${h}" rx="20" fill="#000"/><rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="19.5" fill="none" stroke="#1f1f1f"/>`;
const head = (title, when, w) => `<text x="40" y="50" font-size="13" letter-spacing="2.5" fill="#a6a6a6">${title}</text>
<text x="${w - 40}" y="50" font-size="13" fill="#666" text-anchor="end">atualizado ${when}</text>`;
const STYLE = `.d{animation:roll 2.8s cubic-bezier(.16,.84,.24,1) both}@keyframes roll{from{transform:translateY(0)}to{transform:translateY(var(--to))}}
.c{opacity:0;animation:in .5s ease-out forwards}@keyframes in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.b{transform-box:fill-box;transform-origin:left;transform:scaleX(0);animation:grow 1.1s cubic-bezier(.16,.84,.24,1) forwards}@keyframes grow{to{transform:scaleX(1)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;opacity:1!important;transform:none!important}}`;

// A number whose digits roll up from 0 when the page opens, centred on cx.
function odometer(n, cx, top, size = 60) {
  const digits = String(n).split(''), W = size * 0.62, H = size * 1.15, x0 = cx - (digits.length * W) / 2;
  const cols = digits.map((d, i) => {
    const steps = (Math.min(3, digits.length - 1 - i) + 1) * 10 + Number(d);
    const strip = Array.from({ length: steps + 1 }, (_, k) => `<text x="${(x0 + i * W + W / 2).toFixed(1)}" y="${(top + H * 0.82 + k * H).toFixed(1)}">${k % 10}</text>`).join('');
    return `<g class="d" style="--to:${(-steps * H).toFixed(1)}px;transform:translateY(${(-steps * H).toFixed(1)}px)">${strip}</g>`;
  }).join('');
  const id = `o${Math.round(cx)}`;
  return `<defs><clipPath id="${id}"><rect x="${cx - 200}" y="${top}" width="400" height="${H}"/></clipPath></defs>
<g clip-path="url(#${id})" font-size="${size}" font-weight="300" fill="#fff" letter-spacing="-1" text-anchor="middle">${cols}</g>`;
}

export function drawNumbers(s, when) {
  const W = 900, Hh = 250, items = [
    [s.commits, 'COMMITS', 'em todos os anos'],
    [s.year, 'CONTRIBUIÇÕES', 'nos últimos 12 meses'],
    [s.streak.cur, 'DIAS SEGUIDOS', `recorde: ${s.streak.best} dias`],
    [s.repos, 'REPOSITÓRIOS', 'próprios e da Trueware'],
  ];
  const cell = (W - 80) / items.length;
  const body = items.map(([n, label, sub], i) => {
    const cx = 40 + cell * i + cell / 2;
    return `${odometer(n, cx, 82)}
<text x="${cx}" y="185" font-size="12" letter-spacing="3" fill="#c4c4c4" text-anchor="middle">${label}</text>
<text x="${cx}" y="208" font-size="12" fill="#666" text-anchor="middle">${sub}</text>
${i ? `<line x1="${40 + cell * i}" y1="92" x2="${40 + cell * i}" y2="200" stroke="#1f1f1f"/>` : ''}`;
  }).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${s.commits} commits, ${s.year} contribuições no último ano, ${s.streak.cur} dias seguidos, ${s.repos} repositórios">
<style>${STYLE}</style>${card(W, Hh)}<g ${FONT}>${head('NO GITHUB', when, W)}
${body}</g></svg>\n`;
}

export function drawCalendar(weeks, total, when) {
  const W = 900, Hh = 250, sz = 12, gap = 3.6, x0 = 40, y0 = 98;
  const max = Math.max(1, ...weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount)));
  const shade = (c) => (c === 0 ? '#141414' : ['#3d3d3d', '#7a7a7a', '#bdbdbd', '#ffffff'][Math.min(3, Math.floor(((c - 1) / max) * 4))]);
  const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  let last = -1, labels = '';
  const cols = weeks.map((w, i) => {
    const x = x0 + i * (sz + gap), m = new Date(w.contributionDays[0].date + 'T12:00').getMonth();
    if (m !== last && i < weeks.length - 2) { labels += `<text x="${x}" y="${y0 - 10}" font-size="11" fill="#666">${months[m]}</text>`; last = m; }
    const cells = w.contributionDays.map((d) => {
      const wd = new Date(d.date + 'T12:00').getDay();
      return `<rect x="${x.toFixed(1)}" y="${(y0 + wd * (sz + gap)).toFixed(1)}" width="${sz}" height="${sz}" rx="3" fill="${shade(d.contributionCount)}"><title>${d.date}: ${d.contributionCount}</title></rect>`;
    }).join('');
    return `<g class="c" style="animation-delay:${(i * 0.022).toFixed(3)}s">${cells}</g>`;
  }).join('');
  const lx = W - 40 - 5 * (sz + gap) - 34;
  const legend = `<text x="${lx - 8}" y="${Hh - 22}" font-size="11" fill="#666" text-anchor="end">menos</text>`
    + ['#141414', '#3d3d3d', '#7a7a7a', '#bdbdbd', '#ffffff'].map((f, i) => `<rect x="${lx + i * (sz + gap)}" y="${Hh - 32}" width="${sz}" height="${sz}" rx="3" fill="${f}"/>`).join('')
    + `<text x="${lx + 5 * (sz + gap) + 4}" y="${Hh - 22}" font-size="11" fill="#666">mais</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${total} contribuições no último ano">
<style>${STYLE}</style>${card(W, Hh)}<g ${FONT}>${head('CONTRIBUIÇÕES', when, W)}
<text x="40" y="${Hh - 22}" font-size="13" fill="#c4c4c4"><tspan font-weight="600" fill="#fff">${fmt(total)}</tspan> contribuições nos últimos 12 meses</text>
${labels}${cols}${legend}</g></svg>\n`;
}

export function drawLanguages(langs, when) {
  const W = 900, shades = ['#ffffff', '#c9c9c9', '#9a9a9a', '#717171', '#525252', '#3a3a3a', '#2a2a2a'];
  const rows = Math.ceil(langs.length / 2), Hh = 150 + rows * 34;
  let x = 40; const bw = W - 80;
  const bar = langs.map((l, i) => {
    const w = (l.pct / 100) * bw, seg = `<rect class="b" style="animation-delay:${(i * 0.12).toFixed(2)}s" x="${x.toFixed(1)}" y="78" width="${Math.max(0, w - 2).toFixed(1)}" height="14" rx="3" fill="${shades[i]}"/>`;
    x += w; return seg;
  }).join('');
  const list = langs.map((l, i) => {
    const cx = i < rows ? 40 : 470, cy = 136 + (i % rows) * 34;
    return `<g class="c" style="animation-delay:${(0.3 + i * 0.08).toFixed(2)}s"><circle cx="${cx + 6}" cy="${cy - 5}" r="6" fill="${shades[i]}" stroke="#323232"/>
<text x="${cx + 22}" y="${cy}" font-size="15" fill="#fff">${l.name}</text>
<text x="${cx + 390}" y="${cy}" font-size="15" fill="#a6a6a6" text-anchor="end">${l.pct.toFixed(1).replace('.', ',')}%</text></g>`;
  }).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Linguagens: ${langs.map((l) => `${l.name} ${l.pct.toFixed(0)}%`).join(', ')}">
<style>${STYLE}</style>${card(W, Hh)}<g ${FONT}>${head('LINGUAGENS MAIS USADAS', when, W)}
<rect x="40" y="78" width="${bw}" height="14" rx="3" fill="#141414"/>${bar}
${list}</g></svg>\n`;
}

// The Trueware Download and Optimizer code lives in private repositories that the default token cannot read.
// Until METRICS_TOKEN is set, their languages (bytes measured from the code, Dec 2026) are added here.
const TRUEWARE = [
  { nameWithOwner: 'Trueware Optimizer + Download', languages: { edges: Object.entries({
    Rust: 818848, JavaScript: 486626, CSS: 177876, HTML: 64676, TypeScript: 57780, NSIS: 37397, PLpgSQL: 28948, PowerShell: 6158,
  }).map(([name, size]) => ({ size, node: { name } })) } },
];

async function collect() {
  const base = await gql(`query($login:String!){ user(login:$login){
    contributionsCollection{ contributionYears contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } }
    repositories(first:100, ownerAffiliations:[OWNER, ORGANIZATION_MEMBER, COLLABORATOR], isFork:false){ totalCount
      nodes{ nameWithOwner languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name } } } } } } }`, { login: LOGIN });
  const u = base.user, cc = u.contributionsCollection;
  let commits = 0;
  for (const y of cc.contributionYears) {
    const d = await gql(`query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){ contributionsCollection(from:$from,to:$to){ totalCommitContributions restrictedContributionsCount } } }`,
      { login: LOGIN, from: `${y}-01-01T00:00:00Z`, to: `${y}-12-31T23:59:59Z` });
    commits += d.user.contributionsCollection.totalCommitContributions;
  }
  const extra = process.env.METRICS_TOKEN ? [] : TRUEWARE;
  const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
  return {
    numbers: { commits, year: cc.contributionCalendar.totalContributions, streak: streaks(days), repos: u.repositories.totalCount + (extra.length ? 2 : 0) },
    weeks: cc.contributionCalendar.weeks, langs: languages([...u.repositories.nodes, ...extra]),
  };
}

if (process.argv[2]) {
  const out = process.argv[2]; mkdirSync(out, { recursive: true });
  const when = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
  const s = await collect();
  writeFileSync(`${out}/numeros.svg`, drawNumbers(s.numbers, when));
  writeFileSync(`${out}/contribuicoes.svg`, drawCalendar(s.weeks, s.numbers.year, when));
  writeFileSync(`${out}/linguagens.svg`, drawLanguages(s.langs, when));
  console.log(JSON.stringify({ ...s.numbers, langs: s.langs }));
}
