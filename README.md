# Elsewhere

One-to-one text chat with random strangers around the world. Each person's location is blacked out, and only they can show it, as a continent, a country, or a city.

## How it works

1. Pick a language, confirm you're 18 or older, and start looking.
2. The matcher prefers someone in a different country, then widens to anyone after 12 seconds.
3. Chat. Show or hide your location at any point. End, report, or find someone else.

No accounts. A browser tab is a session: reloading resumes the chat, and closing the tab forgets it.

## Built with

- TanStack Start, React 19, and Tailwind CSS 4
- Netlify Functions for the API, with short polling
- Netlify Database (Postgres) with Drizzle ORM
- A scheduled function that erases old chats every 10 minutes

## Run it locally

```bash
pnpm install
pnpm dev
```

The local database starts empty. With the dev server running, apply the migrations with `env -u NETLIFY_DB_URL netlify db migrations apply`. To chat with yourself, open two tabs; expect about 12 seconds before two people in the same country are matched.

## Reviewing reports

Reported chats are saved in the `reports` table with the reason and a transcript, and deleted after 90 days. There is no review screen; read them with:

```bash
netlify db connect --query "SELECT created_at, reason, transcript FROM reports ORDER BY created_at DESC LIMIT 20"
```
