// Reads public GitHub numbers and saves them to data/github.json
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const dir = new URL('./', import.meta.url);
const { username } = JSON.parse(await readFile(new URL('config.json', dir), 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN, so no data was fetched. The cards will use sample data.');
  process.exit(0);
}
const query = `query($login:String!,$after:String){user(login:$login){
  pullRequests{totalCount} issues{totalCount} followers{totalCount}
  contributionsCollection{totalCommitContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}
  repositories(ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC,first:100,after:$after){totalCount pageInfo{hasNextPage endCursor}
    nodes{stargazerCount languages(first:20,orderBy:{field:SIZE,direction:DESC}){edges{size node{name color}}}}}}}`;
let user, after = null, stars = 0;
const sizes = {};
do {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables: { login: username, after } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors || !json.data?.user) throw new Error(`GitHub API error ${res.status}: ${JSON.stringify(json.errors ?? json.message)}`);
  user = json.data.user;
  for (const repo of user.repositories.nodes) {
    stars += repo.stargazerCount;
    for (const { size, node } of repo.languages.edges) {
      sizes[node.name] ??= { name: node.name, color: node.color ?? '#8b949e', size: 0 };
      sizes[node.name].size += size;
    }
  }
  after = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (after);
// Pinned repos become the featured projects. If this fails, the projects in config.json are used.
let pinned = [];
try {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query: `query($login:String!){user(login:$login){pinnedItems(first:6,types:REPOSITORY){nodes{... on Repository{name url description isPrivate primaryLanguage{name color} repositoryTopics(first:4){nodes{topic{name}}}}}}}}`, variables: { login: username } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json.message));
  pinned = json.data.user.pinnedItems.nodes
    .filter((r) => r?.name && !r.isPrivate && r.name.toLowerCase() !== username.toLowerCase())
    .map((r) => ({ name: r.name, url: r.url, text: r.description ?? '', lang: r.primaryLanguage?.name ?? '', color: r.primaryLanguage?.color ?? '#8b949e', tags: r.repositoryTopics.nodes.map((n) => n.topic.name) }));
} catch (error) {
  console.log(`Could not read pinned repos: ${error.message}`);
}
const calendar = user.contributionsCollection.contributionCalendar;
const data = {
  pinned,
  commits: user.contributionsCollection.totalCommitContributions,
  prs: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  stars,
  repos: user.repositories.totalCount,
  followers: user.followers.totalCount,
  total: calendar.totalContributions,
  weeks: calendar.weeks.map((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))),
  languages: Object.values(sizes).sort((a, b) => b.size - a.size),
};
await mkdir(new URL('data/', dir), { recursive: true });
await writeFile(new URL('data/github.json', dir), JSON.stringify(data));
console.log(`Saved: ${data.total} contributions, ${data.repos} repos, ${data.languages.length} languages, ${pinned.length} pinned.`);
