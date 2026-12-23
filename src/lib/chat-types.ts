import { z } from 'zod'

import { CONTINENTS, COUNTRY_CODES, LANGUAGES } from './places'

export const MESSAGE_MAX = 1000

export const REPORT_REASONS = {
  sexual: 'Sexual content',
  minor: 'They seem to be under 18',
  hate: 'Hate or harassment',
  threat: 'Threats or violence',
  location: 'Pushing me to reveal where I am',
  scam: 'Spam or a scam',
} as const

export type ReportReason = keyof typeof REPORT_REASONS

/** What someone chooses to show. The server never fills this in for them. */
export const placeInput = z.discriminatedUnion('level', [
  z.object({ level: z.literal('continent'), continent: z.enum(CONTINENTS) }),
  z.object({
    level: z.literal('country'),
    country: z.string().refine((code) => COUNTRY_CODES.includes(code)),
  }),
  z.object({
    level: z.literal('city'),
    country: z.string().refine((code) => COUNTRY_CODES.includes(code)),
    city: z.string().trim().min(1).max(60),
  }),
])

export type PlaceInput = z.infer<typeof placeInput>

const cursor = {
  chatId: z.uuid().nullable().default(null),
  after: z.number().int().min(0).default(0),
}

export const chatRequest = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('join'),
    language: z.string().refine((code) => Object.hasOwn(LANGUAGES, code)),
    adult: z.literal(true),
  }),
  z.object({
    action: z.literal('sync'),
    typing: z.boolean().default(false),
    ...cursor,
  }),
  z.object({
    action: z.literal('send'),
    clientId: z.uuid(),
    body: z.string().trim().min(1).max(MESSAGE_MAX),
    ...cursor,
  }),
  z.object({ action: z.literal('show'), place: placeInput, ...cursor }),
  z.object({ action: z.literal('hide'), ...cursor }),
  z.object({ action: z.literal('end'), ...cursor }),
  z.object({ action: z.literal('leave'), ...cursor }),
  z.object({
    action: z.literal('report'),
    reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason]),
    ...cursor,
  }),
])

export type ChatRequest = z.input<typeof chatRequest>

export type ChatMessage = {
  id: number
  mine: boolean
  kind: 'text' | 'shown' | 'hidden'
  body: string
  at: string
}

export type ChatView = {
  id: string
  language: string
  me: { alias: string; place: string | null }
  partner: {
    alias: string
    place: string | null
    typing: boolean
    quiet: boolean
  }
  ended: null | 'you' | 'partner' | 'lost'
  messages: ChatMessage[]
}

export type ChatState =
  | { status: 'idle' }
  | { status: 'waiting'; online: number }
  | { status: 'chatting'; chat: ChatView }

export type ChatResponse = { state: ChatState; token?: string }
