// Rewrites the "Latest activity" block in README.md: the newest non-merge commit of each pinned repo, newest first, max 5.
// Runs daily from .github/workflows/readme.yml. Needs GITHUB_TOKEN (Actions provides it). No dependencies.
import { readFileSync, writeFileSync } from 'node:fs';

const USER = 'BaoTNguyen';
const headers = { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'User-Agent': 'profile-readme' };
const gh = async (path, init) => {
  const res = await fetch(`https://api.github.com${path}`, { headers, ...init });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
};

const q = `{ user(login: "${USER}") { pinnedItems(first: 6, types: REPOSITORY) { nodes { ... on Repository { name } } } } }`;
const pins = (await gh('/graphql', { method: 'POST', body: JSON.stringify({ query: q }) })).data.user.pinnedItems.nodes.map((n) => n.name);

const latest = [];
for (const repo of pins) {
  const commits = await gh(`/repos/${USER}/${repo}/commits?per_page=20`);
  const c = commits.find((c) => !/^Merge (pull request|branch)/.test(c.commit.message));
  if (c) latest.push({ repo, date: c.commit.author?.date ?? c.commit.committer.date });
}
latest.sort((a, b) => b.date.localeCompare(a.date));

const fmt = (d) => new Date(d).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const md = latest.slice(0, 5)
  .map((r) => `- [**${fmt(r.date)}**](https://github.com/${USER}/${r.repo}/commits) · [${r.repo}](https://github.com/${USER}/${r.repo})`)
  .join('\n');

const readme = readFileSync('README.md', 'utf8');
const markers = /(<!-- activity starts -->)[\s\S]*?(<!-- activity ends -->)/;
if (!markers.test(readme)) throw new Error('activity markers missing from README.md');
const next = readme.replace(markers, `$1\n${md}\n$2`);
// ponytail: an empty pin list writes an empty block; GitHub shows "Popular repositories" then anyway.
writeFileSync('README.md', next);
console.log(md || '(no pinned repos)');
