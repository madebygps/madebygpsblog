# Copilot instructions for madebygpsblog

A personal blog built with Astro (static output) and hosted on GitHub Pages.

## Tech stack
- Astro 6, TypeScript, plain CSS. No UI framework, no CSS framework.
- Content is Markdown files. GitHub Actions builds and deploys the site to GitHub Pages.

## Project structure
- `src/pages/` - routes. File names map to URLs. `[brackets]` are dynamic routes.
- `src/layouts/BaseLayout.astro` - shared page shell and all global styles.
- `src/components/` - reusable page pieces.
- `src/content/blog/` - blog posts as Markdown.
- `src/content.config.ts` - the schema every blog post must follow.
- `src/lib/` - helper functions (e.g. tag slug, reading stats).
- `src/data/reading/` - reading tracker data: `books.json` and `log.csv`. Update it with `scripts/reading.mjs`, not by hand when possible.
- `scripts/reading.mjs` - CLI for the reading tracker (`log`, `start`, `finish`, `import-storygraph`). The "Reading update" workflow runs it. See `docs/reading-shortcut.md`.
- `public/` - static assets copied as-is.

## Commands
- `npm run dev` - local dev server.
- `npm run build` - build static site to `dist/`. Run this to verify changes.
- `npm run preview` - preview the build.

## Blog posts
- File name uses lowercase-dashed words and becomes the URL slug.
- Frontmatter fields are defined in `src/content.config.ts`: `title`, `description`, `pubDate` (required); `updatedDate`, `tags` (max 2), `featureImage` (URL), `canonicalUrl` (URL) (optional).
- Adding a new field means updating `src/content.config.ts` first, or the build fails.

## Styling
All styles live in one global `<style>` block in `BaseLayout.astro`. Reuse the
`--` CSS variables defined there instead of hardcoding colors.

## Logging reading from chat
When I send a short message like "Monte 32", it is a reading log. Do not edit files and do not make a branch. Run the "Reading update" workflow, which commits the change to `main` itself.
- Find the book in `src/data/reading/books.json`: a book with `"status": "reading"` whose title or id contains my word. Ignore case. If no book or more than one book matches, ask me.
- Log a page: `gh workflow run reading-update.yml --ref main -f action=log -f book=<id> -f page=<page>`
- Finish a book ("done Monte"): `gh workflow run reading-update.yml --ref main -f action=finish -f book=<id>`
- Start a book ("start 9780063021426"): `gh workflow run reading-update.yml --ref main -f action=start -f book=<isbn>`
- If I name a day ("yesterday"), add `-f date=YYYY-MM-DD` in New York time. Otherwise leave the date out.
- Wait a few seconds, get the run id with `gh run list --workflow reading-update.yml --limit 1 --json databaseId --jq '.[0].databaseId'`, then run `gh run watch <id> --exit-status`. Tell me the result in one line.

## Working rules
- Never commit to `main`. Branch first, named `madebygps/<topic>`.
- When talking to me, use clear, plain language. No jargon. No em dashes.
- No hacks or workarounds. If a fix needs a refactor, say so. Never silence linters or tests.
- Keep changes small and scoped to the request.
