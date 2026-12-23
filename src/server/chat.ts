import { createHash, randomBytes, randomUUID } from 'node:crypto'

import { and, asc, eq, gt, isNull, ne, or, sql } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '../../db/index.js'
import { chats, messages, reports, sessions } from '../../db/schema.js'
import {
  chatRequest,
  type ChatResponse,
  type ChatState,
  type PlaceInput,
} from '@/lib/chat-types'
import { countryName } from '@/lib/places'
import { newAlias } from './aliases'

type Session = typeof sessions.$inferSelect
type Chat = typeof chats.$inferSelect
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Input = z.output<typeof chatRequest>

const WAITING_FRESH = sql`now() - interval '20 seconds'`
const QUIET_AFTER_MS = 25_000
const LOST_AFTER_MS = 90_000
const PREFER_ABROAD_MS = 12_000
const ALLOW_REMATCH_MS = 30_000
const REPORTS_TO_BLOCK = 3
const SENDS_PER_10S = 10

class ChatError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const since = (date: Date | null) =>
  date ? Date.now() - date.getTime() : Infinity

export async function handleChat(request: Request): Promise<Response> {
  const parsed = chatRequest.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return fail(400, 'That request wasn’t understood.')

  try {
    const token = request.headers.get('authorization')?.replace(/^Bearer /i, '')
    return Response.json(await run(parsed.data, token), {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    if (error instanceof ChatError) return fail(error.status, error.message)
    console.error('Chat request failed', error)
    return fail(500, 'Something went wrong on our side. Try again.')
  }
}

export async function countOnline(exceptId?: string): Promise<number> {
  return db.$count(
    sessions,
    and(
      ne(sessions.status, 'idle'),
      gt(sessions.lastSeenAt, sql`now() - interval '45 seconds'`),
      exceptId ? ne(sessions.id, exceptId) : undefined,
    ),
  )
}

function fail(status: number, error: string) {
  return Response.json(
    { error },
    { status, headers: { 'Cache-Control': 'no-store' } },
  )
}

async function run(input: Input, token?: string): Promise<ChatResponse> {
  if (input.action === 'join') return join(input.language, token)

  const me = await authenticate(
    token,
    input.action === 'sync' ? input.typing : false,
  )
  if (!me) throw new ChatError(401, 'This chat session has expired.')

  switch (input.action) {
    case 'sync':
      if (me.status === 'waiting') await withMatchLock((tx) => match(tx, me.id))
      break
    case 'send':
      await write(me, input.chatId, async (tx, chat) => {
        const [{ recent }] = await tx
          .select({ recent: sql<number>`count(*)::int` })
          .from(messages)
          .where(
            and(
              eq(messages.chatId, chat.id),
              eq(messages.senderId, me.id),
              gt(messages.createdAt, sql`now() - interval '10 seconds'`),
            ),
          )
        if (recent >= SENDS_PER_10S)
          throw new ChatError(429, 'That’s a lot at once. Wait a few seconds.')
        await tx
          .insert(messages)
          .values({
            chatId: chat.id,
            senderId: me.id,
            clientId: input.clientId,
            kind: 'text',
            body: input.body,
          })
          .onConflictDoNothing({ target: messages.clientId })
      })
      break
    case 'show':
      await setPlace(me, input.chatId, describe(input.place))
      break
    case 'hide':
      await setPlace(me, input.chatId, null)
      break
    case 'end':
      await withMatchLock((tx) => endCurrentChat(tx, me.id))
      break
    case 'leave':
      await withMatchLock(async (tx) => {
        await endCurrentChat(tx, me.id)
        await tx
          .update(sessions)
          .set({ status: 'idle', chatId: null, country: null, typingAt: null })
          .where(eq(sessions.id, me.id))
      })
      return { state: { status: 'idle' } }
    case 'report':
      await report(me, input.chatId, input.reason)
      break
  }

  return { state: await readState(me.id, input.chatId, input.after) }
}

async function authenticate(
  token: string | undefined,
  typing: boolean,
): Promise<Session | undefined> {
  if (!token) return undefined
  const [session] = await db
    .update(sessions)
    .set({
      lastSeenAt: sql`now()`,
      typingAt: typing ? sql`now()` : null,
    })
    .where(eq(sessions.tokenHash, hash(token)))
    .returning()
  return session
}

async function join(language: string, token?: string): Promise<ChatResponse> {
  const known = await authenticate(token, false)
  if (known?.blocked)
    throw new ChatError(
      403,
      'Several people reported this session, so it can’t start new chats.',
    )

  const waiting = {
    status: 'waiting' as const,
    alias: newAlias(),
    language,
    country: visitorCountry(),
    chatId: null,
  }

  if (known) {
    await withMatchLock(async (tx) => {
      await endCurrentChat(tx, known.id)
      await tx
        .update(sessions)
        .set({ ...waiting, waitingSince: sql`now()` })
        .where(eq(sessions.id, known.id))
      await match(tx, known.id)
    })
    return { state: await readState(known.id, null, 0) }
  }

  const newToken = randomBytes(32).toString('base64url')
  const [{ id }] = await db
    .insert(sessions)
    .values({ ...waiting, tokenHash: hash(newToken), waitingSince: sql`now()` })
    .returning({ id: sessions.id })
  await withMatchLock((tx) => match(tx, id))
  return { token: newToken, state: await readState(id, null, 0) }
}

/** Used only to prefer strangers abroad; cleared as soon as a match is made. */
function visitorCountry(): string | null {
  const { Netlify } = globalThis as {
    Netlify?: { context?: { geo?: { country?: { code?: string } } } | null }
  }
  return Netlify?.context?.geo?.country?.code ?? null
}

/** Serialises everything that moves people in or out of a chat. */
function withMatchLock<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(726101)`)
    return work(tx)
  })
}

async function match(tx: Tx, myId: string) {
  const [me] = await tx.select().from(sessions).where(eq(sessions.id, myId))
  if (me?.status !== 'waiting' || me.blocked) return

  const waited = since(me.waitingSince)
  const abroad = me.country
    ? sql`${sessions.country} is distinct from ${me.country}`
    : // A bare `true` is not a legal ORDER BY expression in Postgres.
      sql`${sessions.id} is not null`

  const [other] = await tx
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.status, 'waiting'),
        eq(sessions.blocked, false),
        ne(sessions.id, me.id),
        gt(sessions.lastSeenAt, WAITING_FRESH),
        me.language === 'any'
          ? undefined
          : or(
              eq(sessions.language, me.language),
              eq(sessions.language, 'any'),
            ),
        waited > PREFER_ABROAD_MS ? undefined : abroad,
        waited > ALLOW_REMATCH_MS
          ? undefined
          : sql`not exists (
              select 1 from chats c
              where c.created_at > now() - interval '10 minutes'
                and ((c.a_id = ${me.id} and c.b_id = ${sessions.id})
                  or (c.b_id = ${me.id} and c.a_id = ${sessions.id})))`,
        sql`not exists (
          select 1 from reports r
          where (r.reporter_id = ${me.id} and r.reported_id = ${sessions.id})
             or (r.reported_id = ${me.id} and r.reporter_id = ${sessions.id}))`,
      ),
    )
    .orderBy(sql`(${abroad}) desc`, sql`random()`)
    .limit(1)
  if (!other) return

  const [chat] = await tx
    .insert(chats)
    .values({
      aId: me.id,
      bId: other.id,
      aAlias: me.alias,
      bAlias: other.alias,
      language: me.language === 'any' ? other.language : me.language,
    })
    .returning({ id: chats.id })

  await tx
    .update(sessions)
    .set({
      status: 'chatting',
      chatId: chat.id,
      country: null,
      waitingSince: null,
      typingAt: null,
    })
    .where(or(eq(sessions.id, me.id), eq(sessions.id, other.id)))
}

async function endCurrentChat(tx: Tx, myId: string) {
  await tx
    .update(chats)
    .set({ endedAt: sql`now()`, endedBy: myId })
    .where(
      and(isNull(chats.endedAt), or(eq(chats.aId, myId), eq(chats.bId, myId))),
    )
}

/**
 * Runs a write against the caller's open chat. Holding the chat row makes
 * message ids commit in order, which the `after` cursor depends on.
 */
async function write(
  me: Session,
  chatId: string | null,
  work: (tx: Tx, chat: Chat) => Promise<void>,
) {
  if (!me.chatId || me.chatId !== chatId)
    throw new ChatError(409, 'That chat is over.')
  await db.transaction(async (tx) => {
    const [chat] = await tx
      .select()
      .from(chats)
      .where(eq(chats.id, chatId))
      .for('update')
    if (!chat || chat.endedAt) throw new ChatError(409, 'That chat is over.')
    await work(tx, chat)
  })
}

function setPlace(me: Session, chatId: string | null, place: string | null) {
  return write(me, chatId, async (tx, chat) => {
    await tx
      .update(chats)
      .set(chat.aId === me.id ? { aPlace: place } : { bPlace: place })
      .where(eq(chats.id, chat.id))
    // The place itself stays out of the message log, so hiding removes it.
    await tx.insert(messages).values({
      chatId: chat.id,
      senderId: me.id,
      clientId: randomUUID(),
      kind: place ? 'shown' : 'hidden',
    })
  })
}

function describe(place: PlaceInput): string {
  if (place.level === 'continent') return place.continent
  const country = countryName(place.country)
  return place.level === 'city' ? `${place.city}, ${country}` : country
}

async function report(me: Session, chatId: string | null, reason: string) {
  if (!me.chatId || me.chatId !== chatId)
    throw new ChatError(409, 'That chat is no longer open here.')

  await withMatchLock(async (tx) => {
    const [chat] = await tx.select().from(chats).where(eq(chats.id, chatId))
    if (!chat) throw new ChatError(409, 'That chat has already been erased.')
    const reportedId = chat.aId === me.id ? chat.bId : chat.aId

    const [already] = await tx
      .select({ id: reports.id })
      .from(reports)
      .where(and(eq(reports.chatId, chatId), eq(reports.reporterId, me.id)))
    if (!already) {
      const log = await tx
        .select()
        .from(messages)
        .where(and(eq(messages.chatId, chatId), eq(messages.kind, 'text')))
        .orderBy(asc(messages.id))
      await tx.insert(reports).values({
        chatId,
        reporterId: me.id,
        reportedId,
        reason,
        transcript: log.map((m) => ({
          from: m.senderId === me.id ? 'reporter' : 'reported',
          body: m.body,
          at: m.createdAt.toISOString(),
        })),
      })
    }

    await endCurrentChat(tx, me.id)

    const [{ reporters }] = await tx
      .select({
        reporters: sql<number>`count(distinct ${reports.reporterId})::int`,
      })
      .from(reports)
      .where(eq(reports.reportedId, reportedId))
    if (reporters >= REPORTS_TO_BLOCK)
      await tx
        .update(sessions)
        .set({ blocked: true })
        .where(eq(sessions.id, reportedId))
  })
}

async function readState(
  myId: string,
  knownChatId: string | null,
  after: number,
): Promise<ChatState> {
  const [me] = await db.select().from(sessions).where(eq(sessions.id, myId))
  if (!me || me.status === 'idle') return { status: 'idle' }
  if (me.status === 'waiting')
    return { status: 'waiting', online: await countOnline(me.id) }

  const [chat] = await db
    .select()
    .from(chats)
    .where(eq(chats.id, me.chatId ?? myId))
  if (!chat) return { status: 'idle' }

  const iAmA = chat.aId === me.id
  const partnerId = iAmA ? chat.bId : chat.aId

  const [[partner], log] = await Promise.all([
    db
      .select({ seen: sessions.lastSeenAt, typingAt: sessions.typingAt })
      .from(sessions)
      .where(eq(sessions.id, partnerId)),
    db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.chatId, chat.id),
          gt(messages.id, knownChatId === chat.id ? after : 0),
        ),
      )
      .orderBy(asc(messages.id))
      .limit(500),
  ])

  let ended: 'you' | 'partner' | 'lost' | null = null
  if (chat.endedAt) {
    ended =
      chat.endedBy === me.id
        ? 'you'
        : chat.endedBy === partnerId
          ? 'partner'
          : 'lost'
  } else if (since(partner?.seen ?? null) > LOST_AFTER_MS) {
    await db
      .update(chats)
      .set({ endedAt: sql`now()` })
      .where(and(eq(chats.id, chat.id), isNull(chats.endedAt)))
    ended = 'lost'
  }

  return {
    status: 'chatting',
    chat: {
      id: chat.id,
      language: chat.language,
      me: {
        alias: iAmA ? chat.aAlias : chat.bAlias,
        place: iAmA ? chat.aPlace : chat.bPlace,
      },
      partner: {
        alias: iAmA ? chat.bAlias : chat.aAlias,
        place: iAmA ? chat.bPlace : chat.aPlace,
        // Once the chat ends, the partner's activity is none of our business.
        typing: !ended && since(partner?.typingAt ?? null) < 5_000,
        quiet: !ended && since(partner?.seen ?? null) > QUIET_AFTER_MS,
      },
      ended,
      messages: log.map((m) => ({
        id: m.id,
        mine: m.senderId === me.id,
        kind: m.kind,
        body: m.body,
        at: m.createdAt.toISOString(),
      })),
    },
  }
}
