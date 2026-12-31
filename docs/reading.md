# Reading on the blog

Track books and reading sessions in [Readwise Books](https://readwise.io/books).
The blog reads the current and finished shelves and this year's totals from the
[Readwise Books public feed](https://readwise.io/books_api#public). It does not
write to Readwise. The old tracker remains in Git history. Its shortcut and
workflow are no longer in use.

## Setup

1. Sign in to Readwise and open [Your public tokens](https://readwise.io/books_api#public-tokens-manage).
2. Create or choose a **Books public token** for the site. Do not use a personal access token. Creating a public token makes your published shelves and totals available to anyone who has the token.
3. Set the repository's Actions secret with `gh secret set READWISE_BOOKS_PUBLIC_TOKEN --repo madebygps/madebygpsblog`. Enter the public token at the prompt.

The reading heat map covers the last 12 weeks. It needs per-day session data,
and the public feed only publishes year totals. The heat map therefore calls
`GET /stats/sessions-by-day` with a **personal access token**
(https://readwise.io/access_token), stored as the `READWISE_BOOKS_TOKEN`
Actions secret. The token is only used at build time and never reaches the
published site. Without it the page falls back to the year totals block.

```
gh secret set READWISE_BOOKS_TOKEN --repo madebygps/madebygpsblog
```

The profile ID is set in `src/lib/reading.ts`. For local builds with live data,
set `READWISE_BOOKS_PUBLIC_TOKEN` and `READWISE_BOOKS_TOKEN` in `.env`. Keep
`.env` out of Git.

The daily Pages build refreshes the data. Main-branch builds require the token.
If Readwise fails, the build fails and the last successful site stays online.
Local and pull request builds without a token show an unavailable message
instead of live data.
