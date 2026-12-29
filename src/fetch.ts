import { execFileSync } from 'node:child_process';

export type ContributionLevel = 0 | 1 | 2 | 3 | 4;

export interface ContributionDay {
  date: string;
  count: number;
  weekday: number; // 0 (Sun) - 6 (Sat)
  level: ContributionLevel;
}

export interface ContributionWeek {
  days: ContributionDay[];
}

export interface LanguageStat {
  name: string;
  size: number;
  color: string;
}

export interface ContributionData {
  username: string;
  totalContributions: number;
  currentStreak: number;
  longestStreak: number;
  weeks: ContributionWeek[];
  languages: LanguageStat[];
  generatedAt: string;
}

interface GraphQLContributionDay {
  date: string;
  contributionCount: number;
  weekday: number;
  contributionLevel:
    | 'NONE'
    | 'FIRST_QUARTILE'
    | 'SECOND_QUARTILE'
    | 'THIRD_QUARTILE'
    | 'FOURTH_QUARTILE';
}

interface GraphQLLanguageEdge {
  size: number;
  node: {
    name: string;
    color: string | null;
  };
}

interface GraphQLResponse {
  data?: {
    user?: {
      contributionsCollection?: {
        contributionCalendar?: {
          totalContributions: number;
          weeks: Array<{
            contributionDays: GraphQLContributionDay[];
          }>;
        };
      };
      repositories?: {
        nodes?: Array<{
          languages?: {
            edges?: GraphQLLanguageEdge[];
          };
        }>;
      };
    };
  };
  errors?: Array<{ message: string }>;
}

const CONTRIBUTIONS_QUERY = `
query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            weekday
            contributionLevel
          }
        }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: { field: UPDATED_AT, direction: DESC }) {
      nodes {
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

function mapLevel(level: GraphQLContributionDay['contributionLevel']): ContributionLevel {
  switch (level) {
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    case 'NONE':
    default:
      return 0;
  }
}

export function calculateStreaks(days: ContributionDay[]): {
  currentStreak: number;
  longestStreak: number;
} {
  if (days.length === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  let longestStreak = 0;
  let running = 0;

  for (const day of days) {
    if (day.count > 0) {
      running++;
      if (running > longestStreak) {
        longestStreak = running;
      }
    } else {
      running = 0;
    }
  }

  // Current streak: count backwards from today (or yesterday if today has 0 so far)
  let currentStreak = 0;
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].count === 0) {
    idx--;
  }
  while (idx >= 0 && days[idx].count > 0) {
    currentStreak++;
    idx--;
  }

  return { currentStreak, longestStreak };
}

function aggregateLanguages(
  nodes: Array<{ languages?: { edges?: GraphQLLanguageEdge[] } }> | undefined,
): LanguageStat[] {
  if (!nodes || nodes.length === 0) return [];

  const map = new Map<string, LanguageStat>();
  for (const repo of nodes) {
    const edges = repo.languages?.edges ?? [];
    for (const edge of edges) {
      if (!edge.node?.name || edge.size <= 0) continue;
      const existing = map.get(edge.node.name);
      if (existing) {
        existing.size += edge.size;
      } else {
        map.set(edge.node.name, {
          name: edge.node.name,
          size: edge.size,
          color: edge.node.color || '#9EA6B2',
        });
      }
    }
  }

  return [...map.values()].sort((a, b) => b.size - a.size);
}

async function queryGitHubGraphQL(username: string): Promise<GraphQLResponse> {
  const token = process.env.CONTRIB_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN;

  if (token) {
    const response = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'kuniharumaki-pop-grass',
      },
      body: JSON.stringify({
        query: CONTRIBUTIONS_QUERY,
        variables: { login: username },
      }),
    });

    if (!response.ok) {
      throw new Error(`GitHub GraphQL API failed with HTTP ${response.status}: ${await response.text()}`);
    }

    return (await response.json()) as GraphQLResponse;
  }

  // Local fallback: use authenticated `gh` CLI if available
  try {
    const stdout = execFileSync(
      'gh',
      ['api', 'graphql', '-f', `query=${CONTRIBUTIONS_QUERY}`, '-f', `login=${username}`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return JSON.parse(stdout) as GraphQLResponse;
  } catch (error) {
    throw new Error(
      `No GitHub token found (CONTRIB_TOKEN / GH_TOKEN / GITHUB_TOKEN) and \`gh\` CLI fallback failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export async function fetchContributions(username: string): Promise<ContributionData> {
  const result = await queryGitHubGraphQL(username);

  if (result.errors && result.errors.length > 0) {
    throw new Error(`GitHub GraphQL error: ${result.errors.map((e) => e.message).join('; ')}`);
  }

  const calendar = result.data?.user?.contributionsCollection?.contributionCalendar;
  if (!calendar) {
    throw new Error(`Could not find contribution calendar for user "${username}"`);
  }

  const weeks: ContributionWeek[] = calendar.weeks.map((week) => ({
    days: week.contributionDays.map((day) => ({
      date: day.date,
      count: day.contributionCount,
      weekday: day.weekday,
      level: mapLevel(day.contributionLevel),
    })),
  }));

  const flatDays = weeks.flatMap((w) => w.days);
  const { currentStreak, longestStreak } = calculateStreaks(flatDays);
  const languages = aggregateLanguages(result.data?.user?.repositories?.nodes);

  return {
    username,
    totalContributions: calendar.totalContributions,
    currentStreak,
    longestStreak,
    weeks,
    languages,
    generatedAt: new Date().toISOString(),
  };
}

export function generateMockContributions(username: string): ContributionData {
  const weeks: ContributionWeek[] = [];
  const endDate = new Date();
  endDate.setUTCHours(0, 0, 0, 0);

  // Align start to Sunday ~52 weeks ago
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - 52 * 7 - startDate.getUTCDay());

  let seed = 20261226;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  let totalContributions = 0;
  const cursor = new Date(startDate);

  while (cursor <= endDate) {
    const days: ContributionDay[] = [];
    for (let weekday = 0; weekday < 7 && cursor <= endDate; weekday++) {
      const r = nextRand();
      let level: ContributionLevel = 0;
      let count = 0;
      if (r > 0.34) {
        if (r < 0.58) {
          level = 1;
          count = 1 + Math.floor(nextRand() * 2);
        } else if (r < 0.78) {
          level = 2;
          count = 3 + Math.floor(nextRand() * 4);
        } else if (r < 0.92) {
          level = 3;
          count = 7 + Math.floor(nextRand() * 5);
        } else {
          level = 4;
          count = 12 + Math.floor(nextRand() * 10);
        }
      }
      totalContributions += count;
      days.push({
        date: cursor.toISOString().slice(0, 10),
        count,
        weekday,
        level,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push({ days });
  }

  const flatDays = weeks.flatMap((w) => w.days);
  const { currentStreak, longestStreak } = calculateStreaks(flatDays);

  return {
    username,
    totalContributions,
    currentStreak,
    longestStreak,
    weeks,
    languages: [
      { name: 'C++', size: 364124, color: '#f34b7d' },
      { name: 'Python', size: 114717, color: '#3572A5' },
      { name: 'TypeScript', size: 46741, color: '#3178c6' },
      { name: 'JavaScript', size: 32524, color: '#f1e05a' },
      { name: 'C', size: 23052, color: '#555555' },
      { name: 'HTML', size: 15734, color: '#e34c26' },
    ],
    generatedAt: new Date().toISOString(),
  };
}
