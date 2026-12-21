import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const CONFIG_PATH = path.resolve('profile/config.json');
const OUTPUT_PATH = path.resolve('profile/data/github.json');
const GRAPHQL_URL = 'https://api.github.com/graphql';

const USER_QUERY = `
  query($login: String!) {
    user(login: $login) {
      login
      followers {
        totalCount
      }
      contributionsCollection {
        contributionYears
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      pullRequests(states: [OPEN, CLOSED, MERGED]) {
        totalCount
      }
      issues(states: [OPEN, CLOSED]) {
        totalCount
      }
      allRepositories: repositories(first: 1, ownerAffiliations: OWNER) {
        totalCount
      }
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: { field: PUSHED_AT, direction: DESC }) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          isPrivate
          stargazerCount
          defaultBranchRef {
            target {
              ... on Commit {
                history(first: 10) {
                  nodes {
                    oid
                    messageHeadline
                    committedDate
                    author {
                      name
                    }
                  }
                }
              }
            }
          }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

const REPOS_PAGE_QUERY = `
  query($login: String!, $cursor: String!) {
    user(login: $login) {
      repositories(first: 100, after: $cursor, ownerAffiliations: OWNER, isFork: false) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          isPrivate
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

const YEAR_COMMITS_QUERY = `
  query($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        restrictedContributionsCount
      }
    }
  }
`;

async function graphqlRequest(token, query, variables) {
  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'satyamsrj-profile-cards'
    },
    body: JSON.stringify({ query, variables })
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

function computeStreaks(days) {
  if (!days || days.length === 0) {
    return {
      currentStreak: { count: 0, start: null, end: null },
      longestStreak: { count: 0, start: null, end: null }
    };
  }

  let longestCount = 0;
  let longestStart = null;
  let longestEnd = null;
  let runCount = 0;
  let runStart = null;

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (runCount === 0) runStart = day.date;
      runCount += 1;
      if (runCount >= longestCount) {
        longestCount = runCount;
        longestStart = runStart;
        longestEnd = day.date;
      }
    } else {
      runCount = 0;
      runStart = null;
    }
  }

  // Current streak: count backwards from latest day (allowing today to be 0 if yesterday > 0)
  let currentCount = 0;
  let currentStart = null;
  let currentEnd = null;
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0) {
    idx -= 1;
  }
  if (idx >= 0 && days[idx].contributionCount > 0) {
    currentEnd = days[idx].date;
    while (idx >= 0 && days[idx].contributionCount > 0) {
      currentCount += 1;
      currentStart = days[idx].date;
      idx -= 1;
    }
  }

  return {
    currentStreak: { count: currentCount, start: currentStart, end: currentEnd },
    longestStreak: { count: longestCount, start: longestStart, end: longestEnd }
  };
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.log('GITHUB_TOKEN not set; skipping GitHub API fetch (render will use sample data if profile/data/github.json is absent).');
    process.exit(0);
  }

  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const login = config.username;

  const firstPage = await graphqlRequest(token, USER_QUERY, { login });
  const user = firstPage.user;
  if (!user) {
    throw new Error(`GitHub user "${login}" not found.`);
  }

  const repoNodes = [...(user.repositories.nodes || [])];
  let pageInfo = user.repositories.pageInfo;
  while (pageInfo?.hasNextPage && pageInfo?.endCursor) {
    const nextPage = await graphqlRequest(token, REPOS_PAGE_QUERY, {
      login,
      cursor: pageInfo.endCursor
    });
    const nextRepos = nextPage.user?.repositories;
    if (!nextRepos) break;
    repoNodes.push(...(nextRepos.nodes || []));
    pageInfo = nextRepos.pageInfo;
  }

  let stars = 0;
  const languageTotals = new Map();
  for (const repo of repoNodes) {
    stars += repo.stargazerCount || 0;
    const edges = repo.languages?.edges || [];
    const repoLangTotal = edges.reduce((sum, e) => sum + (e.size || 0), 0);
    if (repoLangTotal <= 0) continue;

    // Equal per-repo weighting so one repo with vendored C/SDK files does not skew the profile
    for (const edge of edges) {
      const langName = edge.node?.name;
      if (!langName || !edge.size) continue;
      const prev = languageTotals.get(langName) || {
        name: langName,
        color: edge.node.color || null,
        size: 0
      };
      prev.size += (edge.size / repoLangTotal) * 10000;
      languageTotals.set(langName, prev);
    }
  }

  const languages = [...languageTotals.values()].sort((a, b) => b.size - a.size);
  const recentCommits = [];
  for (const repo of user.repositories.nodes || []) {
    if (repo.isPrivate) continue;
    const historyNodes = repo.defaultBranchRef?.target?.history?.nodes || [];
    for (const c of historyNodes) {
      if (!c?.oid || !c?.messageHeadline) continue;
      if (
        c.author?.name === 'github-actions[bot]' ||
        c.messageHeadline.startsWith('chore: update profile cards')
      ) {
        continue;
      }
      recentCommits.push({
        sha: c.oid.slice(0, 7),
        repo: repo.name,
        message: c.messageHeadline,
        date: c.committedDate
      });
    }
  }
  recentCommits.sort((a, b) => new Date(b.date) - new Date(a.date));

  const calendar = user.contributionsCollection.contributionCalendar;
  const days = (calendar.weeks || []).flatMap((w) => w.contributionDays || []);
  const streaks = computeStreaks(days);

  const years = user.contributionsCollection.contributionYears || [];
  let commits = 0;
  if (years.length > 0) {
    for (const year of years) {
      const yData = await graphqlRequest(token, YEAR_COMMITS_QUERY, {
        login,
        from: `${year}-01-01T00:00:00Z`,
        to: `${year}-12-31T23:59:59Z`
      });
      const col = yData.user?.contributionsCollection;
      commits += (col?.totalCommitContributions || 0) + (col?.restrictedContributionsCount || 0);
    }
  } else {
    commits =
      (user.contributionsCollection.totalCommitContributions || 0) +
      (user.contributionsCollection.restrictedContributionsCount || 0);
  }
  const prs = Math.max(
    user.contributionsCollection.totalPullRequestContributions || 0,
    user.pullRequests?.totalCount || 0
  );
  const issues = Math.max(
    user.contributionsCollection.totalIssueContributions || 0,
    user.issues?.totalCount || 0
  );

  const payload = {
    username: user.login,
    fetchedAt: new Date().toISOString(),
    stats: {
      commits,
      prs,
      issues,
      stars,
      repos: user.allRepositories?.totalCount || user.repositories.totalCount || repoNodes.length,
      followers: user.followers?.totalCount || 0
    },
    languages,
    recentCommits: recentCommits.slice(0, 6),
    calendar: {
      totalContributions: calendar.totalContributions || 0,
      weeks: calendar.weeks || [],
      ...streaks
    }
  };

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`Fetched GitHub data for ${user.login} -> ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
