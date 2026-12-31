import { z } from 'astro/zod';

const SEARCH_URL = 'https://api.github.com/search/issues';
const QUERY = 'org:learntocloud author:madebygps is:pr is:merged';
const COUNT = 3;

export type Contribution = {
  title: string;
  url: string;
  repo: string;
  merged: string;
};

const searchSchema = z.object({
  items: z.array(z.object({
    title: z.string(),
    html_url: z.url({ protocol: /^https$/ }),
    repository_url: z.url(),
    pull_request: z.object({ merged_at: z.iso.datetime({ offset: true }).nullable() })
  }))
});

// Turns "docs(diagrams): add lesson skill" into "Add lesson skill".
function cleanTitle(title: string) {
  const text = title.replace(/^\w+(\([^)]*\))?!?:\s*/, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Reads GPS's most recently merged pull requests across the Learn to Cloud organization when the
// site builds. If GitHub does not answer, the build continues and the home page leaves the panel out.
export async function getLearnToCloudWork(): Promise<Contribution[]> {
  try {
    const url = new URL(SEARCH_URL);
    url.search = new URLSearchParams({ q: QUERY, sort: 'updated', order: 'desc', per_page: '20' }).toString();
    const token: string | undefined = import.meta.env.GITHUB_TOKEN;
    const response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      signal: AbortSignal.timeout(10_000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { items } = searchSchema.parse(await response.json());
    // Search sorts by last update, so sort again by merge time.
    return items
      .flatMap((item) => (item.pull_request.merged_at ? [{ ...item, merged_at: item.pull_request.merged_at }] : []))
      .sort((a, b) => b.merged_at.localeCompare(a.merged_at))
      .slice(0, COUNT)
      .map((item) => ({
        title: cleanTitle(item.title),
        url: item.html_url,
        repo: item.repository_url.split('/').pop() ?? '',
        merged: item.merged_at.slice(0, 10)
      }));
  } catch (error) {
    console.warn(`Could not load Learn to Cloud work: ${error instanceof Error ? error.message : error}`);
    return [];
  }
}
