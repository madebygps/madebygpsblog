import booksData from '../data/reading/books.json';
import logText from '../data/reading/log.csv?raw';

export type Book = {
  id: string;
  title: string;
  author: string;
  isbn: string | null;
  pages: number | null;
  cover: string | null;
  status: 'reading' | 'finished';
  started: string | null;
  finished: string | null;
  // Page where tracking started, for books begun partway through (such as a combined edition).
  startPage?: number;
  favorite?: boolean;
  category?: Category;
};

// Every book category. Add a new one here before you use it in books.json.
export const CATEGORIES = [
  'Biography',
  'Business',
  'Creativity',
  'Fiction',
  'History',
  'Memoir',
  'Mystery and thriller',
  'Personal finance',
  'Philosophy',
  'Psychology',
  'Sci-fi and fantasy',
  'Science',
  'Self-help',
  'Society',
  'Spirituality',
  'Technology'
] as const;

export type Category = (typeof CATEGORIES)[number];

export type HeatDay = { date: string; pages: number; level: 0 | 1 | 2 | 3 | 4 } | null;

const TIME_ZONE = 'America/New_York';
const DAY_MS = 86_400_000;

// Page counts that set each heat map shade, from light to dark.
export const HEAT_LEVELS = [1, 10, 25, 50] as const;

// Number of recent days used to estimate the days left in a book.
const PACE_DAYS = 14;

const books = booksData as Book[];
for (const book of books) {
  if (book.category && !CATEGORIES.includes(book.category)) {
    throw new Error(`Book "${book.id}" has the category "${book.category}", which is not in CATEGORIES in src/lib/reading.ts.`);
  }
}
const entries = logText
  .split(/\r?\n/)
  .slice(1)
  .filter((line) => line.trim())
  .map((line) => {
    const [date, book, page] = line.split(',');
    return { date, book, page: Number(page) };
  })
  .sort((a, b) => a.date.localeCompare(b.date));

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);
const addDays = (date: string, days: number) => toDate(toTime(date) + days * DAY_MS);
const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY_MS);

export const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date());

export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(toTime(date)));
}

// Pages read on a day are the gain over the last page logged for that book.
const pagesByDay = new Map<string, number>();
const startPage = (id: string) => books.find((book) => book.id === id)?.startPage ?? 0;
const lastPage = new Map<string, number>();
const lastRead = new Map<string, string>();
for (const entry of entries) {
  const gain = Math.max(0, entry.page - (lastPage.get(entry.book) ?? startPage(entry.book)));
  pagesByDay.set(entry.date, (pagesByDay.get(entry.date) ?? 0) + gain);
  lastPage.set(entry.book, entry.page);
  lastRead.set(entry.book, entry.date);
}

function sumPages(from: string, to: string) {
  let total = 0;
  for (const [date, pages] of pagesByDay) if (date >= from && date <= to) total += pages;
  return total;
}

function currentStreak() {
  let day = (pagesByDay.get(today) ?? 0) > 0 ? today : addDays(today, -1);
  let streak = 0;
  while ((pagesByDay.get(day) ?? 0) > 0) {
    streak++;
    day = addDays(day, -1);
  }
  return streak;
}

const year = today.slice(0, 4);

export const stats = {
  lastSevenDays: sumPages(addDays(today, -6), today),
  thisYear: sumPages(`${year}-01-01`, today),
  booksThisYear: books.filter((book) => book.finished?.startsWith(year)).length,
  streak: currentStreak(),
  year
};

export const currentBooks = books
  .filter((book) => book.status === 'reading')
  .map((book) => {
    const page = lastPage.get(book.id) ?? 0;
    const percent = book.pages ? Math.min(100, Math.round((page / book.pages) * 100)) : null;
    const start = book.started ?? entries.find((entry) => entry.book === book.id)?.date ?? today;
    const daysReading = daysBetween(start, today) + 1;
    // Pace uses recent days only, so an old pause does not slow the estimate.
    const paceDays = Math.min(daysReading, PACE_DAYS);
    const paceStart = addDays(today, -paceDays);
    const pageBefore = entries.filter((entry) => entry.book === book.id && entry.date <= paceStart).at(-1)?.page ?? book.startPage ?? 0;
    const pace = Math.max(0, page - pageBefore) / paceDays;
    const remaining = book.pages ? book.pages - page : 0;
    const daysLeft = remaining > 0 && daysReading >= 3 && pace > 0 ? Math.ceil(remaining / pace) : null;
    return { ...book, page, percent, daysLeft, lastRead: lastRead.get(book.id) ?? null };
  })
  .sort((a, b) => (b.lastRead ?? '').localeCompare(a.lastRead ?? ''));

export const finishedBooks = books
  .filter((book) => book.status === 'finished')
  .sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? ''))
  .map((book) => ({ ...book, year: book.finished?.slice(0, 4) ?? null }));

export const finishedYears = [...new Set(finishedBooks.map((book) => book.year).filter((year) => year !== null))];

export const finishedCategories = CATEGORIES.filter((category) => finishedBooks.some((book) => book.category === category));

// A year of weeks, Sunday to Saturday, ending with the current week.
export const heatmap = (() => {
  const end = today;
  const start = addDays(end, -364 - new Date(toTime(end)).getUTCDay());
  const weeks: HeatDay[][] = [];
  for (let day = start; day <= addDays(end, 6 - new Date(toTime(end)).getUTCDay()); day = addDays(day, 1)) {
    if (new Date(toTime(day)).getUTCDay() === 0) weeks.push([]);
    const pages = pagesByDay.get(day) ?? 0;
    const level = HEAT_LEVELS.filter((min) => pages >= min).length as 0 | 1 | 2 | 3 | 4;
    weeks.at(-1)!.push(day > end ? null : { date: day, pages, level });
  }

  const months = weeks.flatMap((week, column) => {
    const first = week.find((day) => day && day.date.endsWith('-01'));
    if (!first) return [];
    return [{ column: column + 1, label: formatDate(first.date, { month: 'short' }) }];
  });

  const days = weeks.flat().filter((day) => day !== null);
  return {
    weeks,
    months,
    totalPages: days.reduce((total, day) => total + day.pages, 0),
    activeDays: days.filter((day) => day.pages > 0).length
  };
})();
