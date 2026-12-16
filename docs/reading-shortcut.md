# Reading tracker: iPhone shortcut setup

The page at `/reading/` shows what I am reading, pages per day, a heat map, and finished books.
All of it is built from two files:

- `src/data/reading/books.json`: one entry per book.
- `src/data/reading/log.csv`: one row per book per day, with the page I am on.

An iPhone shortcut starts the "Reading update" GitHub Action.
The Action runs `scripts/reading.mjs`, commits the change to `main`, and starts the deploy.
The site updates about two minutes later.

## 1. Make a GitHub token

1. Go to GitHub > Settings > Developer settings > Personal access tokens > Fine-grained tokens.
2. Select **Generate new token**.
3. Name it `Reading shortcut`. Set an expiration date. Put the date in your calendar so you remember to renew it.
4. Under **Repository access**, select **Only select repositories** and pick `madebygps/madebygpsblog`.
5. Under **Repository permissions**, set **Actions** to **Read and write**. Leave the rest as they are.
6. Generate the token and copy it. You will paste it into the shortcuts.

The token can only start workflows in this one repository. It cannot push code.

## 2. The request that every shortcut sends

Each shortcut ends with a **Get Contents of URL** action:

- URL: `https://api.github.com/repos/madebygps/madebygpsblog/actions/workflows/reading-update.yml/dispatches`
- Method: `POST`
- Headers:
  - `Authorization`: `Bearer <your token>`
  - `Accept`: `application/vnd.github+json`
- Request Body: `JSON`
  - `ref` (Text): `main`
  - `inputs` (Dictionary): the fields listed for each shortcut below. Make every value Text.

GitHub replies with an empty body when the request works.
The Action runs after that. If the Action fails (for example, because of a wrong book id), GitHub sends you an email.

## 3. "Log page" shortcut

Use this one every time you read.

1. **Get Contents of URL**: `https://madebygps.com/reading/current.json`. This is a list of the books you are reading now, as title and id.
2. **Choose from List**: pick from the output of step 1. Prompt: `Which book?`
3. **Get Dictionary Value**: get the value for the key **Chosen Item** in the output of step 1. This is the book id.
4. **Ask for Input**: Number. Prompt: `What page are you on?`
5. **Format Date**: Current Date, Custom format `yyyy-MM-dd`.
6. **Get Contents of URL** (the request from section 2) with these `inputs`:
   - `action`: `log`
   - `book`: Dictionary Value from step 3
   - `page`: Provided Input from step 4
   - `date`: Formatted Date from step 5

Tips:

- Add the shortcut to your Home Screen or the Action Button.
- If you type the wrong page, run it again on the same day. The new page replaces the old one.
- A book you just started shows in `current.json` only after the site deploys.

## 4. "Start book" shortcut

1. **Scan QR or Barcode**. Point it at the barcode on the back of the book. That is the ISBN.
2. **Format Date**: Current Date, Custom format `yyyy-MM-dd`.
3. **Get Contents of URL** (the request from section 2) with these `inputs`:
   - `action`: `start`
   - `book`: the scanned text from step 1
   - `date`: Formatted Date from step 2

The Action gets the title, author, page count, and cover from [Open Library](https://openlibrary.org).
If the page count is wrong, add an **Ask for Input** step and send its value as `pages`.
If Open Library does not have the book, the Action fails. Add the book by hand (section 7).

## 5. "Finish book" shortcut

1. Do steps 1 to 3 of "Log page".
2. **Format Date**: Current Date, Custom format `yyyy-MM-dd`.
3. **Get Contents of URL** with these `inputs`:
   - `action`: `finish`
   - `book`: Dictionary Value
   - `date`: Formatted Date

If the last logged page is less than the total, the Action logs the last page for you.

## 6. Log from the GitHub app or website

You can also run the Action without the shortcut.
Go to the repository > Actions > Reading update > Run workflow, and fill in the fields.

You can also tell a Copilot agent session in this repository something like "Monte 32".
The rule in `.github/copilot-instructions.md` tells the agent to find the book and run the Action for you.

## 7. Edit the data by hand

You can edit `src/data/reading/books.json` directly, on GitHub or locally. A book looks like this:

```json
{
  "id": "babel",
  "title": "Babel",
  "author": "R. F. Kuang",
  "isbn": "9780063021426",
  "pages": 545,
  "cover": "https://covers.openlibrary.org/b/id/12767785-L.jpg",
  "status": "reading",
  "started": "2026-12-01",
  "finished": null,
  "category": "Sci-fi and fantasy"
}
```

- `status` is `reading` or `finished`. A finished book also has `"finished": "YYYY-MM-DD"`. A book you are reading has `"finished": null`.
- If you do not know `isbn`, `pages`, `cover`, or `started`, set it to `null`. Without `pages`, the page shows no progress bar.
- `category` is one value from the `CATEGORIES` list in `src/lib/reading.ts`. The finished table can filter by it. The shortcut does not set a category, so add it by hand after you start a book. To use a new category, add it to `CATEGORIES` first, or the build fails.
- Optional: add `"startPage": 416` if you start tracking partway into a book, for example a combined edition where you already read the first book. The heat map then counts pages only after that page.
- Optional: add `"favorite": true` to show a star next to the book in the finished table.
- `id` must be unique. The log uses it.

## 8. Fix missing covers

Run this from the repository folder:

```sh
node scripts/reading.mjs covers
```

It checks every cover link. If a cover is missing or does not load, it searches Open Library by ISBN, then by title and author, then Google Books. It lists the books it could not find a cover for. For those, paste an image URL into `cover` by hand.

## 9. Import from StoryGraph

1. On StoryGraph, go to Manage Account > Export StoryGraph Library. Download the CSV.
2. Run this from the repository folder:

   ```sh
   node scripts/reading.mjs import-storygraph --file path/to/storygraph.csv
   ```

3. Check `books.json`, then commit.

The import adds books marked "read" or "currently reading". It skips books that are already in `books.json`, so you can run it again.
StoryGraph does not export page progress, so the heat map starts on the first day you log with the shortcut.
