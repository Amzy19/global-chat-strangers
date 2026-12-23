import { useCallback, useEffect, useRef, useState } from 'react'

import type {
  ChatMessage,
  ChatRequest,
  ChatResponse,
  ChatState,
  ChatView,
  PlaceInput,
  ReportReason,
} from './chat-types'

const TOKEN_KEY = 'elsewhere.token'
const LANGUAGE_KEY = 'elsewhere.language'
const POLL_CHAT_MS = 1_200
const POLL_WAITING_MS = 2_500
const POLL_HIDDEN_MS = 5_000
const TYPING_FOR_MS = 3_000
const GIVE_UP_WAITING_MS = 10 * 60_000

export type Outgoing = { clientId: string; body: string; failed: boolean }

type RequestError = Error & { status?: number }

async function post(body: ChatRequest): Promise<ChatResponse> {
  const token = sessionStorage.getItem(TOKEN_KEY)
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const error: RequestError = new Error(
      data?.error ?? 'Couldn’t reach the server. Try again.',
    )
    error.status = response.status
    throw error
  }
  return data
}

function mergeMessages(old: ChatMessage[], fresh: ChatMessage[]) {
  const byId = new Map(old.map((m) => [m.id, m]))
  for (const m of fresh) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

const cursor = (chat: ChatView | null) => ({
  chatId: chat?.id ?? null,
  after: chat?.messages.at(-1)?.id ?? 0,
})

/**
 * Owns the conversation with /api/chat. The token lives in sessionStorage, so
 * a reload resumes the chat and closing the tab forgets it.
 */
export function useChat() {
  const [state, setState] = useState<ChatState>({ status: 'idle' })
  const [outgoing, setOutgoing] = useState<Outgoing[]>([])
  const [offline, setOffline] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const chatRef = useRef<ChatView | null>(null)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const typedAt = useRef(0)
  const waitingFrom = useRef(0)

  const apply = useCallback((next: ChatState) => {
    if (next.status !== 'chatting') {
      if (next.status === 'waiting' && !waitingFrom.current)
        waitingFrom.current = Date.now()
      chatRef.current = null
      setOutgoing([])
      setState(next)
      return
    }
    waitingFrom.current = 0
    const previous = chatRef.current
    const chat =
      previous?.id === next.chat.id
        ? {
            ...next.chat,
            messages: mergeMessages(previous.messages, next.chat.messages),
          }
        : next.chat
    if (previous?.id !== chat.id) setOutgoing([])
    chatRef.current = chat
    setState({ status: 'chatting', chat })
  }, [])

  /** One request at a time, so an older response can't overwrite a newer one. */
  const request = useCallback(
    (build: () => ChatRequest) => {
      const result = queue.current.then(async () => {
        const data = await post(build())
        if (data.token) sessionStorage.setItem(TOKEN_KEY, data.token)
        setOffline(false)
        apply(data.state)
      })
      queue.current = result.catch(() => undefined)
      return result
    },
    [apply],
  )

  const sync = useCallback(async () => {
    try {
      await request(() => ({
        action: 'sync',
        typing: Date.now() - typedAt.current < TYPING_FOR_MS,
        ...cursor(chatRef.current),
      }))
    } catch (error) {
      if ((error as RequestError).status === 401) {
        sessionStorage.removeItem(TOKEN_KEY)
        apply({ status: 'idle' })
        setNotice('That chat has expired. Start a new one when you’re ready.')
      } else {
        setOffline(true)
      }
    }
  }, [apply, request])

  useEffect(() => {
    if (!sessionStorage.getItem(TOKEN_KEY)) return
    const timer = setTimeout(() => void sync(), 0)
    return () => clearTimeout(timer)
  }, [sync])

  const live =
    state.status === 'waiting' ||
    (state.status === 'chatting' && !state.chat.ended)

  const leave = useCallback(async () => {
    try {
      await request(() => ({ action: 'leave', ...cursor(chatRef.current) }))
    } catch {
      // The server drops anyone who stops checking in, so leaving still works.
      apply({ status: 'idle' })
    }
    waitingFrom.current = 0
  }, [apply, request])

  useEffect(() => {
    if (!live) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const schedule = () => {
      clearTimeout(timer)
      const delay = document.hidden
        ? POLL_HIDDEN_MS
        : state.status === 'waiting'
          ? POLL_WAITING_MS
          : POLL_CHAT_MS
      timer = setTimeout(tick, delay)
    }
    const tick = async () => {
      if (
        state.status === 'waiting' &&
        waitingFrom.current &&
        Date.now() - waitingFrom.current > GIVE_UP_WAITING_MS
      ) {
        await leave()
        setNotice('Nobody turned up in ten minutes, so we stopped looking.')
        return
      }
      await sync()
      if (!stopped) schedule()
    }
    const wake = () => {
      if (document.hidden) return
      clearTimeout(timer)
      timer = setTimeout(tick, 0)
    }

    schedule()
    document.addEventListener('visibilitychange', wake)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [live, state.status, sync, leave])

  const join = useCallback(
    async (language: string) => {
      sessionStorage.setItem(LANGUAGE_KEY, language)
      setNotice(null)
      waitingFrom.current = 0
      await request(() => ({ action: 'join', language, adult: true }))
    },
    [request],
  )

  const next = useCallback(
    () => join(sessionStorage.getItem(LANGUAGE_KEY) ?? 'any'),
    [join],
  )

  const deliver = useCallback(
    async (clientId: string, body: string) => {
      // Fixed when the message is written, so it can't land in a later chat.
      const chatId = chatRef.current?.id ?? null
      typedAt.current = 0
      try {
        await request(() => ({
          action: 'send',
          clientId,
          body,
          ...cursor(chatRef.current),
          chatId,
        }))
        setOutgoing((list) => list.filter((m) => m.clientId !== clientId))
      } catch (error) {
        const { status, message } = error as RequestError
        setOutgoing((list) =>
          list.map((m) =>
            m.clientId === clientId ? { ...m, failed: true } : m,
          ),
        )
        if (status === 429) setNotice(message)
        if (status === 409) void sync()
      }
    },
    [request, sync],
  )

  const send = useCallback(
    (body: string) => {
      const clientId = crypto.randomUUID()
      setNotice(null)
      setOutgoing((list) => [...list, { clientId, body, failed: false }])
      void deliver(clientId, body)
    },
    [deliver],
  )

  const retry = useCallback(
    (message: Outgoing) => {
      setNotice(null)
      setOutgoing((list) =>
        list.map((m) =>
          m.clientId === message.clientId ? { ...m, failed: false } : m,
        ),
      )
      void deliver(message.clientId, message.body)
    },
    [deliver],
  )

  const end = useCallback(
    () => request(() => ({ action: 'end', ...cursor(chatRef.current) })),
    [request],
  )
  const show = useCallback(
    (place: PlaceInput) =>
      request(() => ({ action: 'show', place, ...cursor(chatRef.current) })),
    [request],
  )
  const hide = useCallback(
    () => request(() => ({ action: 'hide', ...cursor(chatRef.current) })),
    [request],
  )
  const report = useCallback(
    (reason: ReportReason) =>
      request(() => ({ action: 'report', reason, ...cursor(chatRef.current) })),
    [request],
  )
  const noteTyping = useCallback((active: boolean) => {
    typedAt.current = active ? Date.now() : 0
  }, [])

  return {
    state,
    outgoing,
    offline,
    notice,
    join,
    next,
    end,
    leave,
    send,
    retry,
    show,
    hide,
    report,
    noteTyping,
  }
}

export type ChatControls = ReturnType<typeof useChat>
