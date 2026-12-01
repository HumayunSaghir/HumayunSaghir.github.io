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

// Repositories shown in the GitHub grid, with a short label and description for each card.
const MORE_REPOS = [
  { name: 'ServiqoMain', title: 'Serviqo', tag: 'Full-stack · AI', description: 'AI-powered marketplace connecting households with nearby electricians and plumbers. Built at the AI Web Forge hackathon.' },
  { name: 'Reader', tag: 'Full-stack · React', description: 'Book tracking and discovery platform with shelves, reviews, reading streaks and book clubs, built as a React single-page app.' },
  { name: 'Leetcode-Solutions', title: 'LeetCode Solutions', tag: 'DSA · C++', description: '200+ LeetCode solutions in C++, organised by problem type, with the approach behind each one.' },
  { name: 'Linux-Bootcamp', title: 'Linux Bootcamp', tag: 'DevOps', description: 'Hands-on guide to the Linux commands and tools used for development and running servers.' },
  { name: 'PeoplePerHourAlerts', title: 'PeoplePerHour Job Alerts', tag: 'Automation · Bot', description: 'Node.js bot that watches PeoplePerHour and sends every new job to WhatsApp within minutes, with the budget, client rating and a direct link.' },
  { name: 'aaxely', title: 'Aaxely', tag: 'Full-stack', description: 'URL shortener with user accounts, cookie-based sessions and custom short links.' },
  { name: 'User-Authentication-System', title: 'User Authentication System', tag: 'Security', description: 'Complete authentication workflow: registration, login, password encryption and protected routes.' },
  { name: 'Backend-with-Nodejs-Express-and-MongoDB', title: 'Backend Engineering Lab', tag: 'Backend', description: 'Hands-on backend projects covering REST APIs, MVC, authentication, authorization and security.' },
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
  const more = MORE_REPOS.filter((m) => byName[m.name]).map((m) => {
    const r = byName[m.name];
    return {
      name: m.title || r.name.replace(/-/g, ' '),
      tag: m.tag,
      description: m.description || r.description,
      language: r.language,
      stars: r.stargazers_count,
      url: r.html_url,
      updated: r.pushed_at,
    };
  });

  // Languages by size of code (bytes), like GitHub's "Most used languages" cards.
  const bytes = {};
  for (const r of own) {
    try {
      const langs = await getJson(r.languages_url, { headers: auth });
      for (const [name, size] of Object.entries(langs)) bytes[name] = (bytes[name] || 0) + size;
    } catch { /* skip a repo that fails */ }
  }
  const totalBytes = Object.values(bytes).reduce((a, b) => a + b, 0);
  const languageShare = Object.entries(bytes)
    .sort((a, b) => b[1] - a[1])
    .map(([name, size]) => ({ name, percent: Math.round((size / totalBytes) * 10000) / 100 }))
    .filter((l) => l.percent >= 0.01)
    .slice(0, 10);

  // Contributions are only available through GraphQL, which needs a token.
  let contributions = previous.github?.contributions ?? null;
  if (process.env.GITHUB_TOKEN) {
    const gql = async (query, variables) => {
      const res = await getJson('https://api.github.com/graphql', {
        method: 'POST',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables }),
      });
      if (res.errors) throw new Error(res.errors[0].message);
      return res.data;
    };
    const levels = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
    const dayQuery = `contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } }`;

    // Last 12 months, for the heatmap.
    const recent = (await gql(`query($u: String!) { user(login: $u) { contributionsCollection { ${dayQuery} } } }`, { u: GITHUB_USER }))
      .user.contributionsCollection.contributionCalendar;

    // Every year since the account was created, for the all-time total and streaks.
    const years = (await gql(`query($u: String!) { user(login: $u) { contributionsCollection { contributionYears } } }`, { u: GITHUB_USER }))
      .user.contributionsCollection.contributionYears;
    const days = new Map();
    for (const y of years) {
      const cal = (await gql(`query($u: String!, $f: DateTime!, $t: DateTime!) { user(login: $u) {
        contributionsCollection(from: $f, to: $t) { ${dayQuery} } } }`,
      { u: GITHUB_USER, f: `${y}-01-01T00:00:00Z`, t: `${y}-12-31T23:59:59Z` })).user.contributionsCollection.contributionCalendar;
      for (const w of cal.weeks) for (const d of w.contributionDays) days.set(d.date, d.contributionCount);
    }
    const today = new Date().toISOString().slice(0, 10);
    const list = [...days.entries()].filter(([d]) => d <= today).sort(([a], [b]) => a.localeCompare(b));
    const total = list.reduce((s, [, n]) => s + n, 0);
    const firstDay = list.find(([, n]) => n > 0)?.[0] ?? null;

    let longest = { days: 0, start: null, end: null };
    let run = { days: 0, start: null };
    for (const [date, n] of list) {
      if (n > 0) {
        run = { days: run.days + 1, start: run.days ? run.start : date };
        if (run.days > longest.days) longest = { days: run.days, start: run.start, end: date };
      } else run = { days: 0, start: null };
    }
    // The current streak survives a day without contributions yet "today".
    let i = list.length - 1;
    if (i >= 0 && list[i][1] === 0) i--;
    const current = { days: 0, start: null, end: i >= 0 ? list[i][0] : null };
    while (i >= 0 && list[i][1] > 0) { current.days++; current.start = list[i][0]; i--; }
    if (!current.days) current.end = null;

    contributions = {
      total,
      since: firstDay,
      lastYear: recent.totalContributions,
      currentStreak: current,
      longestStreak: longest,
      weeks: recent.weeks.map((w) => w.contributionDays.map((d) => [d.date, d.contributionCount, levels[d.contributionLevel] ?? 0])),
    };
  }

  return {
    username: GITHUB_USER,
    url: profile.html_url,
    publicRepos: profile.public_repos,
    followers: profile.followers,
    languages: Object.entries(languageCount).sort((a, b) => b[1] - a[1]).map(([name, repos]) => ({ name, repos })),
    languageShare,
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
