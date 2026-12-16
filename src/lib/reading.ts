import { z } from 'astro/zod';

const FEED = 'https://readwise.io/books/api/v1/public/1625325';
const readingYear = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric'
}).format(new Date());

const bookDate = z.iso.datetime({ offset: true }).nullable().transform((date) => date?.slice(0, 10) ?? null);
const bookPage = z.object({
  results: z.array(z.object({
    title: z.string().nullable(),
    author: z.string().nullable(),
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

export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

async function fetchReading() {
  const token: string | undefined = import.meta.env.READWISE_BOOKS_PUBLIC_TOKEN;
  if (!token) {
    console.warn('Readwise Books is unavailable: READWISE_BOOKS_PUBLIC_TOKEN is not set.');
    return null;
  }

  const request = async (url: URL): Promise<unknown> => {
    const response = await fetch(url, {
      headers: { 'Books-Public-Token': token },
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
      const page = bookPage.parse(await request(url));
      books.push(...page.results);
      url = page.next ? new URL(page.next) : null;
    }
    return books.map((book) => ({
      title: book.title ?? book.product?.title ?? 'Untitled book',
      author: book.author ?? book.product?.author ?? null,
      cover: book.product?.cover_url ?? null,
      started: book.started_reading_at,
      finished: book.finished_reading_at,
      year: book.finished_reading_at?.slice(0, 4) ?? null
    }));
  }

  try {
    const [currentBooks, finishedBooks, stats] = await Promise.all([
      readShelf('currently_reading', '-started_reading_at'),
      readShelf('finished', '-finished_reading_at'),
      request(new URL(`${FEED}/stats?year=${readingYear}`)).then((data) => statsSchema.parse(data))
    ]);
    return { currentBooks, finishedBooks, stats };
  } catch (error) {
    throw new Error('Could not load the Readwise Books feed.', { cause: error });
  }
}

let reading: ReturnType<typeof fetchReading> | undefined;

export function getReading() {
  return import.meta.env.DEV ? fetchReading() : (reading ??= fetchReading());
}
