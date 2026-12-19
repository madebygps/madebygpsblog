import { z } from 'astro/zod';

const API = 'https://readwise.io/books/api/v1';
const FEED = `${API}/public/1625325`;
const readingYear = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric'
}).format(new Date());

const bookDate = z.iso.datetime({ offset: true }).nullable().transform((date) => date?.slice(0, 10) ?? null);
const bookPage = z.object({
  results: z.array(z.object({
    title: z.string().nullable(),
    author: z.string().nullable(),
    rating: z.number().nullable(),
    started_reading_at: bookDate,
    finished_reading_at: bookDate,
    product: z.object({
      title: z.string().nullable(),
      author: z.string().nullable(),
      cover_url: z.url({ protocol: /^https$/ }).nullable()
    }).nullable()
  })),
  next: z.url().nullable()
});
const statsSchema = z.object({
  year: z.literal(Number(readingYear)),
  books_finished: z.number().int().nonnegative(),
  session_count: z.number().int().nonnegative(),
  total_time_seconds: z.number().int().nonnegative()
});
const sessionsByDaySchema = z.object({
  results: z.array(z.object({
    date: z.iso.date(),
    session_count: z.number().int().nonnegative(),
    total_time_seconds: z.number().int().nonnegative()
  }))
});

export type ReadingDay = {
  date: string;
  sessions: number;
  seconds: number;
};

export type HeatmapCell = {
  date: string | null;
  sessions: number;
  seconds: number;
};

// Lays the year out in GitHub-style weeks, Monday first, with the days
// outside the year as null cells.
export function buildHeatmapGrid(days: ReadingDay[], year: number): { weeks: HeatmapCell[][]; monthLabels: Array<string | null> } {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const startOffset = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
  const dayCount = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
  const cells: HeatmapCell[] = [];
  for (let i = 0; i < startOffset; i++) cells.push({ date: null, sessions: 0, seconds: 0 });
  for (let i = 0; i < dayCount; i++) {
    const date = new Date(Date.UTC(year, 0, 1 + i)).toISOString().slice(0, 10);
    const day = byDate.get(date);
    cells.push({ date, sessions: day?.sessions ?? 0, seconds: day?.seconds ?? 0 });
  }
  const weeks: HeatmapCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  let previousMonth = '';
  const monthLabels = weeks.map((week) => {
    const first = week.find((cell) => cell.date)?.date;
    if (!first) return null;
    const month = first.slice(0, 7);
    if (month === previousMonth) return null;
    previousMonth = month;
    return new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(new Date(`${first}T00:00:00Z`));
  });
  return { weeks, monthLabels };
}

export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

async function fetchReading() {
  const token: string | undefined = import.meta.env.READWISE_BOOKS_PUBLIC_TOKEN;
  if (!token) {
    console.warn('Readwise Books is unavailable: READWISE_BOOKS_PUBLIC_TOKEN is not set.');
    return null;
  }

  const request = async (url: URL, headers: Record<string, string>): Promise<unknown> => {
    const response = await fetch(url, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000)
    });
    if (!response.ok) throw new Error(`Readwise Books returned HTTP ${response.status} for ${url.pathname}.`);
    return response.json();
  };

  async function readShelf(status: 'currently_reading' | 'finished', order: string) {
    const first = new URL(`${FEED}/books`);
    first.search = new URLSearchParams({ status, order }).toString();
    const seen = new Set<string>();
    const books: z.output<typeof bookPage>['results'] = [];
    for (let url: URL | null = first; url;) {
      if (url.origin !== first.origin || url.pathname !== first.pathname || seen.has(url.href)) {
        throw new Error(`Readwise Books returned an invalid next page for ${status}.`);
      }
      seen.add(url.href);
      const page = bookPage.parse(await request(url, { 'Books-Public-Token': token }));
      books.push(...page.results);
      url = page.next ? new URL(page.next) : null;
    }
    return books.map((book) => ({
      title: book.title ?? book.product?.title ?? 'Untitled book',
      author: book.author ?? book.product?.author ?? null,
      cover: book.product?.cover_url ?? null,
      rating: book.rating,
      started: book.started_reading_at,
      finished: book.finished_reading_at,
      year: book.finished_reading_at?.slice(0, 4) ?? null
    }));
  }

  const personalToken: string | undefined = import.meta.env.READWISE_BOOKS_TOKEN;
  if (!personalToken) {
    console.warn('The reading heat map is unavailable: READWISE_BOOKS_TOKEN is not set.');
  }
  const readSessionsByDay = async (): Promise<ReadingDay[] | null> => {
    if (!personalToken) return null;
    const url = new URL(`${API}/stats/sessions-by-day`);
    url.search = new URLSearchParams({ from: `${readingYear}-01-01`, to: `${readingYear}-12-31` }).toString();
    const { results } = sessionsByDaySchema.parse(await request(url, { Authorization: `Token ${personalToken}` }));
    return results.map((day) => ({ date: day.date, sessions: day.session_count, seconds: day.total_time_seconds }));
  };

  try {
    const [currentBooks, finishedBooks, stats, dailySessions] = await Promise.all([
      readShelf('currently_reading', '-started_reading_at'),
      readShelf('finished', '-finished_reading_at'),
      request(new URL(`${FEED}/stats?year=${readingYear}`), { 'Books-Public-Token': token }).then((data) => statsSchema.parse(data)),
      readSessionsByDay()
    ]);
    return { currentBooks, finishedBooks, stats, dailySessions };
  } catch (error) {
    throw new Error('Could not load the Readwise Books feed.', { cause: error });
  }
}

let reading: ReturnType<typeof fetchReading> | undefined;

export function getReading() {
  return import.meta.env.DEV ? fetchReading() : (reading ??= fetchReading());
}
