# AGENTS.md

Elsewhere: anonymous one-to-one chat with strangers, where location is hidden unless its owner shows it. TanStack Start on Netlify, Netlify Database via Drizzle.

## Map

- `src/routes/index.tsx`: the only page. Switches between landing, waiting, and chat by state.
- `src/routes/api.chat.ts`: the only endpoint. `POST` takes an `action`; every action returns the full `ChatState`. `GET` returns the online count.
- `src/server/chat.ts`: all server logic (sessions, matching, messages, reports).
- `src/lib/chat-types.ts`: request schemas and response types shared by both sides.
- `src/lib/use-chat.ts`: client state, polling, and the outgoing message queue.
- `src/components/chat/`: screens. `src/components/ui/`: shadcn/ui primitives.
- `db/schema.ts`: tables. After a change run `npx drizzle-kit generate --name <verb_phrase>`; Netlify applies migrations on deploy.
- `netlify/functions/erase-old-chats.mts`: cleanup every 10 minutes. The landing page's retention promises depend on it.

## Privacy rules (keep these true)

- Never send a visitor's detected country to anyone, including in errors or hints such as "matched abroad". It sits in `sessions.country` only while they wait.
- A shown place is always typed or picked by its owner, never prefilled from their connection.
- The message log records that a location was shown, not what it was, so hiding really removes it.
- Aliases and places are stored on the chat, not the session, so an ended chat can't reveal someone's next one.
- Links in messages render as plain text because following one exposes an IP address.
- Fonts are self-hosted. Don't add third-party scripts, fonts, or analytics without asking.
- If you change what is stored or for how long, update the copy in `landing.tsx`.

## Non-obvious decisions

- Match, end, leave, and report all run under one Postgres advisory lock (`withMatchLock`) so nobody lands in two chats.
- Message writes lock the chat row, so ids commit in order and the `after` cursor can't skip one.
- The client sends one request at a time so stale responses can't overwrite newer state.
- `@/server/chat` is imported inside the route handlers because the database client throws at import without a connection string.
- Sessions use `sessionStorage`, so two tabs are two people. Three reports from different sessions block a session, but a new tab gets a new session.

## Style

Colors and fonts are variables in `src/styles.css`: marigold `sun`, green-black ink, Familjen Grotesk for headings, Atkinson Hyperlegible Next for text. The ink bar (`LocationBar`) means "hidden location" and nothing else. Copy is plain and short. No emoji.
