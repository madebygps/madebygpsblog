# Design Direction

<!-- impeccable:design-schema 1 -->

## Thesis

The site is a quiet personal profile: a short introduction and a few things GPS is building, writing, reading, and sharing.

## World

The visual language uses warm white paper, charcoal text, muted olive accents, and restrained rules. Sans-serif headings and navigation keep browsing clear. Serif post text supports close reading. There are no activity cards, engagement counts, or embedded social players.

## Type and Color

Use `--sans` for headings, navigation, archive titles, and metadata. Use `--serif` for post text and book spine titles. Reserve `--mono` for code and technical shelf details. Keep the palette restrained: `--background` is warm white, `--surface` is the paper tone used for code, `--text` is charcoal, `--muted` is a readable gray, and `--accent` is muted olive. Code blocks use a light syntax theme on `--surface`.

## Composition

All content is left-aligned. The shared header, standard pages, and footer use `--measure` (35rem). Posts use `--reading` (35rem). The home page and the Reading page use `--shell` (48rem), and the header widens with them so it lines up with the content. All pages share the same top spacing, profile photo, GPS wordmark, and navigation dimensions. Reserve scrollbar space to prevent horizontal movement between pages. Keep the footer at the bottom of short pages. On small screens, all widths adapt to the viewport.

The home page opens with a one-line bio and the social links. A "Now" dashboard (`NowSection.astro`) follows. "Latest video" is a large feature: the thumbnail and the title sit side by side, and they stack on small screens. Below it, "Reading" and "Writing" sit in two columns, and they stack on small screens. Reading shows the current book with its cover, a progress bar and the other books in progress. Writing shows the latest post as text only. Each panel ends with an "All reading" or "All writing" link. The panels use the mono label with a rule, not cards. The thumbnail uses `maxresdefault.jpg` when it exists and falls back to `hqdefault.jpg`. The video comes from the channel's public RSS feed for full videos only (no Shorts), fetched at build time in `src/lib/youtube.ts`. The daily deploy refreshes it. If the feed fails, the build logs a warning and skips the video row. The full post list lives at `/writing/`, not on the home page. Do not add a More disclosure or affiliate recommendations.

Writing shows titles beside small year labels, with a topic selector that opens the existing tag routes. Keep summaries, per-post dates, and tag chips out of the archive. About uses plain paragraphs and links to the Reading page. Posts retain their dates, descriptions, tags, and readable article links.

Reading (`/reading/`) shows current books with covers and a thin progress rule, a momentum section with stats and a monochrome heat map, and a table of finished books. The table has no covers. Its columns are a favorite star, title, author, category and finished date. Mono uppercase filters above it (year, category, favorites only) hide rows with a small inline script. Without JavaScript the filters stay hidden and the table shows every book. The heat map is the only chart: plain square cells in `--heat-0` to `--heat-4`, computed at build time, with no tooltips library or animation. Data lives in `src/data/reading/`; see `docs/reading-shortcut.md`.

The header contains GPS, Writing, and Reading. The link for the current section is underlined. The footer links “Made with Astro and Azure” to this repository and retains the language switch. `/links` redirects permanently to `/`.

## Interaction

Links retain obvious keyboard focus. Hover underlines text links. Social icons use accessible names and restrained color changes. Topic links remain available without JavaScript. The archive stays calm and readable on touch screens, with no decorative motion required.

## Constraints

Preserve writing and tag URLs, English and Spanish content, semantic links, tag filtering, and the shared layout. Posts live at `/writing/<post>/` and topics at `/writing/tags/<topic>/`. The old `/blog/` addresses redirect permanently to these (see `astro.config.mjs`). Books links use `/reading/`. `/read` redirects permanently to `/reading/`. Avoid new decorative gradients, rounded card grids, heavy shadows, graph canvases other than the reading heat map, and noisy animation.
