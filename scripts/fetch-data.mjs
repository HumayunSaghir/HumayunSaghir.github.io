// Fetches live LeetCode, GitHub and Medium data into data/stats.json.
// Runs in GitHub Actions before every deploy and once a day. If a source fails,
// the previous values for that source are kept, so the site never shows blanks.
//
//   node scripts/fetch-data.mjs            (GITHUB_TOKEN is optional; it enables the contribution graph)

import { readFile, writeFile } from 'node:fs/promises';

const OUT = new URL('../data/stats.json', import.meta.url);
const LEETCODE_USER = 'Humayun8110';
const GITHUB_USER = 'HumayunSaghir';
const MEDIUM_USER = 'hr3296726';

// Repositories shown in the "More on GitHub" grid (the featured projects have their own section).
const MORE_REPOS = [
  'Leetcode-Solutions',
  'GitPeek',
  'Task-Management-System-Backend',
  'User-Authentication-System',
  'aaxely',
  'PagePulse',
];

let previous = {};
try { previous = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* first run */ }

async function attempt(name, fn) {
  try {
    const value = await fn();
    console.log(`ok    ${name}`);
    return value;
  } catch (err) {
    console.warn(`kept  ${name} (previous data): ${err.message}`);
    return previous[name] ?? null;
  }
}

async function getJson(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { 'user-agent': 'portfolio-data-fetcher', ...options.headers } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const leetcode = await attempt('leetcode', async () => {
  const query = `query($u: String!) {
    matchedUser(username: $u) {
      profile { ranking }
      submitStatsGlobal { acSubmissionNum { difficulty count } }
      languageProblemCount { languageName problemsSolved }
      tagProblemCounts {
        advanced { tagName problemsSolved }
        intermediate { tagName problemsSolved }
        fundamental { tagName problemsSolved }
      }
    }
    allQuestionsCount { difficulty count }
  }`;
  const { data } = await getJson('https://leetcode.com/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', referer: 'https://leetcode.com' },
    body: JSON.stringify({ query, variables: { u: LEETCODE_USER } }),
  });
  const user = data?.matchedUser;
  if (!user) throw new Error('user not found');
  const solved = Object.fromEntries(user.submitStatsGlobal.acSubmissionNum.map((d) => [d.difficulty.toLowerCase(), d.count]));
  const totals = Object.fromEntries(data.allQuestionsCount.map((d) => [d.difficulty.toLowerCase(), d.count]));
  const tags = Object.values(user.tagProblemCounts).flat()
    .filter((t) => t.problemsSolved > 0)
    .sort((a, b) => b.problemsSolved - a.problemsSolved);
  return {
    username: LEETCODE_USER,
    url: `https://leetcode.com/u/${LEETCODE_USER}/`,
    solved,
    totals,
    ranking: user.profile.ranking,
    languages: user.languageProblemCount
      .sort((a, b) => b.problemsSolved - a.problemsSolved)
      .map((l) => ({ name: l.languageName, solved: l.problemsSolved })),
    topics: tags.slice(0, 10).map((t) => ({ name: t.tagName, solved: t.problemsSolved })),
  };
});

const github = await attempt('github', async () => {
  const auth = process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
  const profile = await getJson(`https://api.github.com/users/${GITHUB_USER}`, { headers: auth });
  const repos = await getJson(`https://api.github.com/users/${GITHUB_USER}/repos?per_page=100&type=owner`, { headers: auth });
  const own = repos.filter((r) => !r.fork);

  const languageCount = {};
  for (const r of own) if (r.language) languageCount[r.language] = (languageCount[r.language] || 0) + 1;

  const byName = Object.fromEntries(own.map((r) => [r.name, r]));
  const more = MORE_REPOS.filter((n) => byName[n]).map((n) => {
    const r = byName[n];
    return { name: r.name, description: r.description, language: r.language, stars: r.stargazers_count, url: r.html_url, updated: r.pushed_at };
  });

  // The contribution calendar is only available through GraphQL, which needs a token.
  let contributions = previous.github?.contributions ?? null;
  if (process.env.GITHUB_TOKEN) {
    const { data } = await getJson('https://api.github.com/graphql', {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({
        query: `query($u: String!) { user(login: $u) { contributionsCollection { contributionCalendar {
          totalContributions weeks { contributionDays { date contributionCount contributionLevel } } } } } }`,
        variables: { u: GITHUB_USER },
      }),
    });
    const cal = data?.user?.contributionsCollection?.contributionCalendar;
    if (cal) {
      const levels = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
      contributions = {
        total: cal.totalContributions,
        weeks: cal.weeks.map((w) => w.contributionDays.map((d) => [d.date, d.contributionCount, levels[d.contributionLevel] ?? 0])),
      };
    }
  }

  return {
    username: GITHUB_USER,
    url: profile.html_url,
    publicRepos: profile.public_repos,
    followers: profile.followers,
    languages: Object.entries(languageCount).sort((a, b) => b[1] - a[1]).map(([name, repos]) => ({ name, repos })),
    more,
    contributions,
  };
});

const medium = await attempt('medium', async () => {
  const res = await fetch(`https://medium.com/feed/@${MEDIUM_USER}`, { headers: { 'user-agent': 'portfolio-data-fetcher' } });
  if (!res.ok) throw new Error(`${res.status} medium feed`);
  const xml = await res.text();
  const pick = (block, tag) => {
    const m = block.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`));
    return m ? m[1].trim() : '';
  };
  const strip = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/\s+/g, ' ').trim();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, block]) => {
    const content = pick(block, 'content:encoded');
    const paragraphs = [...content.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => strip(m[1])).filter((p) => p.length > 60);
    const excerpt = (paragraphs[0] || strip(content)).slice(0, 220);
    const words = strip(content).split(' ').length;
    return {
      title: strip(pick(block, 'title')),
      url: pick(block, 'link').split('?')[0],
      date: new Date(pick(block, 'pubDate')).toISOString().slice(0, 10),
      excerpt: excerpt.length === 220 ? excerpt.replace(/\s+\S*$/, '') + '…' : excerpt,
      readMinutes: Math.max(1, Math.round(words / 230)),
    };
  });
  if (!items.length) throw new Error('no articles in feed');
  return { url: `https://medium.com/@${MEDIUM_USER}`, articles: items };
});

const stats = { updatedAt: new Date().toISOString(), leetcode, github, medium };
await writeFile(OUT, JSON.stringify(stats, null, 2) + '\n');
console.log('wrote data/stats.json');
