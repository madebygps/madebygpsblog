// Updates the reading data in src/data/reading/.
// The "Reading update" GitHub Action runs this script for the iPhone shortcut.
//
//   node scripts/reading.mjs log --book babel --page 32 [--date 2026-12-16]
//   node scripts/reading.mjs start --isbn 9780063021426 [--pages 545] [--date 2026-12-16]
//   node scripts/reading.mjs finish --book babel [--date 2026-12-16]
//   node scripts/reading.mjs import-storygraph --file storygraph.csv
//   node scripts/reading.mjs covers

import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const BOOKS_FILE = new URL('../src/data/reading/books.json', import.meta.url);
const LOG_FILE = new URL('../src/data/reading/log.csv', import.meta.url);
const LOG_HEADER = 'date,book,page';
const TIME_ZONE = 'America/New_York';
const USER_AGENT = 'madebygps.com reading tracker (https://github.com/madebygps/madebygpsblog)';

function fail(message) {
  console.error(message);
  process.exit(1);
}

function today() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function readDate(value) {
  if (!value) return today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    fail(`The date "${value}" is not in YYYY-MM-DD format.`);
  }
  return value;
}

function readWholeNumber(value, name) {
  if (!/^\d+$/.test(value ?? '')) fail(`The ${name} "${value ?? ''}" is not a whole number.`);
  return Number(value);
}

function slugify(text) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

function uniqueId(books, title) {
  const base = slugify(title) || 'book';
  let id = base;
  for (let n = 2; books.some((book) => book.id === id); n++) id = `${base}-${n}`;
  return id;
}

function normalizeIsbn(value) {
  const isbn = (value ?? '').replace(/[\s-]/g, '').toUpperCase();
  return /^(\d{9}[\dX]|\d{13})$/.test(isbn) ? isbn : null;
}

// Drop the subtitle: "Deep Work: Rules for Focused Success" becomes "Deep Work".
function shortTitle(title) {
  return title.split(/\s*:\s+/)[0].trim();
}

async function loadBooks() {
  return JSON.parse(await readFile(BOOKS_FILE, 'utf8'));
}

async function saveBooks(books) {
  await writeFile(BOOKS_FILE, `${JSON.stringify(books, null, 2)}\n`);
}

async function loadLog() {
  const lines = (await readFile(LOG_FILE, 'utf8')).split(/\r?\n/).slice(1);
  return lines
    .filter((line) => line.trim())
    .map((line) => {
      const [date, book, page] = line.split(',');
      return { date, book, page: Number(page) };
    });
}

async function saveLog(entries) {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.book.localeCompare(b.book));
  const rows = sorted.map((entry) => `${entry.date},${entry.book},${entry.page}`);
  await writeFile(LOG_FILE, `${[LOG_HEADER, ...rows].join('\n')}\n`);
}

// One entry per book per day. A second update on the same day replaces the first,
// so a typo is fixed by sending the right page again.
function upsertEntry(entries, entry) {
  const rest = entries.filter((e) => !(e.date === entry.date && e.book === entry.book));
  return [...rest, entry];
}

function findBook(books, id) {
  const book = books.find((b) => b.id === id);
  if (!book) fail(`There is no book with the id "${id}". Check src/data/reading/books.json.`);
  return book;
}

async function request(url, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    } catch (error) {
      if (attempt === attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

async function fetchJson(url) {
  const response = await request(url);
  if (!response.ok) return null;
  return response.json();
}

async function lookupIsbn(isbn) {
  const edition = await fetchJson(`https://openlibrary.org/isbn/${isbn}.json`);
  if (!edition) return null;

  let authorKeys = (edition.authors ?? []).map((a) => a.key);
  if (authorKeys.length === 0 && edition.works?.[0]?.key) {
    const work = await fetchJson(`https://openlibrary.org${edition.works[0].key}.json`);
    authorKeys = (work?.authors ?? []).map((a) => a.author?.key).filter(Boolean);
  }
  const authors = [];
  for (const key of authorKeys) {
    const author = await fetchJson(`https://openlibrary.org${key}.json`);
    if (author?.name) authors.push(author.name);
  }

  const coverId = edition.covers?.find((id) => id > 0);
  return {
    title: shortTitle(edition.title),
    author: authors.join(', ') || edition.by_statement || 'Unknown author',
    pages: edition.number_of_pages ?? null,
    cover: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : null
  };
}

// Open Library has no image for many ISBNs, so search by title and author too,
// then try Google Books.
async function findCover({ title, author, isbn }) {
  // Match on any author's last name, because StoryGraph sometimes lists a co-author first.
  const lastNames = author.split(',').map((name) => name.trim().split(/\s+/).at(-1)?.toLowerCase()).filter(Boolean);
  const search = new URLSearchParams({ title, limit: '10', fields: 'author_name,cover_i' });
  const openLibrary = await fetchJson(`https://openlibrary.org/search.json?${search}`);
  const coverId = openLibrary?.docs?.find(
    (doc) => doc.cover_i > 0 && doc.author_name?.some((name) => lastNames.some((last) => name.toLowerCase().includes(last)))
  )?.cover_i;
  if (coverId) return `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`;

  const firstAuthor = author.split(',')[0].trim();
  const queries = [isbn && `isbn:${isbn}`, `intitle:"${title}" inauthor:"${firstAuthor}"`].filter(Boolean);
  for (const q of queries) {
    const google = await fetchJson(`https://www.googleapis.com/books/v1/volumes?${new URLSearchParams({ q, maxResults: '5' })}`);
    const image = google?.items?.map((item) => item.volumeInfo?.imageLinks?.thumbnail).find(Boolean);
    if (image) return image.replace(/^http:/, 'https:').replace('&edge=curl', '');
  }
  return null;
}

async function coverWorks(url) {
  const response = await request(url);
  // Open Library sends a blank 1 pixel image instead of a 404 for some missing covers.
  return response.ok && (await response.arrayBuffer()).byteLength > 2000;
}

async function logPage({ book: id, page, date }) {
  const books = await loadBooks();
  const book = findBook(books, id);
  const pageNumber = readWholeNumber(page, 'page');
  const day = readDate(date);

  // Editions differ, so a page past the known total means this copy is longer.
  if (book.pages !== null && pageNumber > book.pages) book.pages = pageNumber;
  if (book.status !== 'reading') {
    book.status = 'reading';
    book.finished = null;
  }

  await saveLog(upsertEntry(await loadLog(), { date: day, book: book.id, page: pageNumber }));
  await saveBooks(books);
  return `Reading: ${book.title}, page ${pageNumber}`;
}

async function startBook({ isbn: rawIsbn, pages, date }) {
  const isbn = normalizeIsbn(rawIsbn);
  if (!isbn) fail(`"${rawIsbn ?? ''}" is not a valid ISBN.`);

  const books = await loadBooks();
  const found = await lookupIsbn(isbn);
  if (!found) fail(`Open Library has no book with ISBN ${isbn}. Add it to books.json by hand.`);

  const book = {
    id: uniqueId(books, found.title),
    title: found.title,
    author: found.author,
    isbn,
    pages: pages ? readWholeNumber(pages, 'page count') : found.pages,
    cover: found.cover ?? (await findCover({ title: found.title, author: found.author, isbn })),
    status: 'reading',
    started: readDate(date),
    finished: null
  };
  books.push(book);
  await saveBooks(books);
  return `Reading: started ${book.title}`;
}

async function finishBook({ book: id, date }) {
  const books = await loadBooks();
  const book = findBook(books, id);
  const day = readDate(date);
  book.status = 'finished';
  book.finished = day;

  const entries = await loadLog();
  const lastPage = Math.max(0, ...entries.filter((e) => e.book === book.id).map((e) => e.page));
  if (book.pages !== null && book.pages > lastPage) {
    await saveLog(upsertEntry(entries, { date: day, book: book.id, page: book.pages }));
  }
  await saveBooks(books);
  return `Reading: finished ${book.title}`;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows;
  return body
    .filter((cells) => cells.some((cell) => cell.trim()))
    .map((cells) => Object.fromEntries(header.map((name, i) => [name.trim(), (cells[i] ?? '').trim()])));
}

function storyGraphDate(value) {
  const match = /(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(value ?? '');
  if (!match) return null;
  const [, y, m, d] = match;
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

async function importStoryGraph({ file }) {
  if (!file) fail('Pass the StoryGraph export with --file.');
  const rows = parseCsv((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
  const required = ['Title', 'Authors', 'ISBN/UID', 'Read Status', 'Dates Read', 'Last Date Read'];
  const missing = required.filter((name) => rows.length && !(name in rows[0]));
  if (missing.length) fail(`The CSV is missing these columns: ${missing.join(', ')}.`);

  const books = await loadBooks();
  let added = 0;
  for (const row of rows) {
    const status = { read: 'finished', 'currently-reading': 'reading' }[row['Read Status']];
    if (!status) continue;

    // "Dates Read" lists every read as "start-end". Use the latest one.
    const latestRead = row['Dates Read'].split(',').at(-1) ?? '';
    const dates = (latestRead.match(/\d{4}[/-]\d{1,2}[/-]\d{1,2}/g) ?? []).map(storyGraphDate);
    const started = status === 'reading' || dates.length > 1 ? dates[0] ?? null : null;
    const finished = status === 'finished' ? dates[1] ?? storyGraphDate(row['Last Date Read']) ?? dates[0] ?? null : null;

    const isbn = normalizeIsbn(row['ISBN/UID']);
    const title = shortTitle(row.Title);
    const duplicate = books.some(
      (book) => (isbn && book.isbn === isbn) || (book.title === title && book.finished === finished)
    );
    if (duplicate) continue;

    const found = isbn ? await lookupIsbn(isbn) : null;
    const author = row.Authors || found?.author || 'Unknown author';
    books.push({
      id: uniqueId(books, title),
      title,
      author,
      isbn,
      pages: found?.pages ?? null,
      cover: found?.cover ?? (await findCover({ title, author, isbn })),
      status,
      started,
      finished
    });
    added++;
  }
  await saveBooks(books);
  return `Reading: imported ${added} books from StoryGraph`;
}

// Finds a cover for every book whose cover is missing or no longer loads.
async function fixCovers() {
  const books = await loadBooks();
  const stillMissing = [];
  let fixed = 0;
  for (const book of books) {
    if (book.cover && (await coverWorks(book.cover))) continue;
    const cover = await findCover(book);
    if (cover && (await coverWorks(cover))) {
      book.cover = cover;
      fixed++;
    } else {
      book.cover = null;
      stillMissing.push(book.id);
    }
  }
  await saveBooks(books);
  const note = stillMissing.length ? ` No cover found for: ${stillMissing.join(', ')}.` : '';
  return `Reading: fixed ${fixed} covers.${note}`;
}

const commands = {
  log: logPage,
  start: startBook,
  finish: finishBook,
  'import-storygraph': importStoryGraph,
  covers: fixCovers
};

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    book: { type: 'string' },
    page: { type: 'string' },
    pages: { type: 'string' },
    isbn: { type: 'string' },
    date: { type: 'string' },
    file: { type: 'string' }
  }
});

const command = commands[positionals[0]];
if (!command) fail(`Use one of these commands: ${Object.keys(commands).join(', ')}.`);

// The GitHub Action passes empty strings for inputs that the shortcut leaves out.
const options = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
console.log(await command(options));
