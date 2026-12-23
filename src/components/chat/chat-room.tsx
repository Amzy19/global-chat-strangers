import { useEffect, useRef, useState } from 'react'
import { Flag } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { ChatMessage, ChatView } from '@/lib/chat-types'
import { LANGUAGES } from '@/lib/places'
import type { ChatControls } from '@/lib/use-chat'
import { cn } from '@/lib/utils'
import { Composer } from './composer'
import { LocationBar } from './location-bar'
import { PlaceDialog } from './place-dialog'
import { ReportDialog } from './report-dialog'

export function ChatRoom({
  chat,
  controls,
}: {
  chat: ChatView
  controls: ChatControls
}) {
  const { outgoing, offline, notice } = controls
  const [placing, setPlacing] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [reported, setReported] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { me, partner, ended } = chat

  const scroller = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const lastId = chat.messages.at(-1)?.id
  useEffect(() => {
    const element = scroller.current
    if (element && pinned.current) element.scrollTop = element.scrollHeight
  }, [lastId, outgoing.length, partner.typing, ended])

  async function attempt(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const status = offline
    ? 'The connection dropped. Trying again…'
    : (error ?? notice)

  return (
    <main className="flex h-dvh flex-col">
      <header className="bg-sun">
        <div className="mx-auto flex max-w-3xl items-start gap-3 px-4 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-2xl leading-tight font-bold">
              {partner.alias}
            </h1>
            <p className="mt-1 flex min-w-0 items-center gap-1.5 text-lg">
              <span>from</span>
              <LocationBar
                place={partner.place}
                className={partner.place ? '[&_bdi]:bg-card' : undefined}
              />
            </p>
          </div>
          <Button
            variant="ghost"
            onClick={() => setReporting(true)}
            disabled={reported}
            className="h-11 px-3 hover:bg-foreground/10"
          >
            <Flag />
            {reported ? 'Reported' : 'Report'}
          </Button>
          {!ended && (
            <Button
              disabled={busy}
              onClick={() => attempt(controls.end)}
              className="h-11 px-4"
            >
              End chat
            </Button>
          )}
        </div>
      </header>

      <div className="border-b bg-card">
        <div className="mx-auto flex min-h-13 max-w-3xl items-center gap-3 px-4 py-1 sm:px-6">
          <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5">
            <span>You’re {me.alias}, from</span>
            <LocationBar place={me.place} />
          </p>
          {!ended && (
            <Button
              variant="outline"
              disabled={busy}
              className="h-10"
              onClick={() =>
                me.place ? attempt(controls.hide) : setPlacing(true)
              }
            >
              {me.place ? 'Hide' : 'Show location'}
            </Button>
          )}
        </div>
      </div>

      <div
        ref={scroller}
        onScroll={({ currentTarget: el }) => {
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-end gap-2 px-4 py-6 sm:px-6">
          <p className="mb-4 max-w-md text-muted-foreground">
            You’re connected.{' '}
            {chat.language === 'any'
              ? 'Neither of you picked a language, so say hello in yours.'
              : `This chat is in ${LANGUAGES[chat.language]}.`}
          </p>
          <div role="log" aria-label="Messages" className="flex flex-col gap-2">
            {chat.messages.map((message) => (
              <Message
                key={message.id}
                message={message}
                partner={partner.alias}
              />
            ))}
          </div>
          {outgoing.map((message) => (
            <div key={message.clientId} className="flex flex-col items-end">
              <Bubble mine faded={!message.failed} body={message.body} />
              {message.failed && !ended && (
                <button
                  type="button"
                  onClick={() => controls.retry(message)}
                  className="min-h-9 text-destructive underline underline-offset-4"
                >
                  Not sent. Try again
                </button>
              )}
              {message.failed && ended && (
                <p className="py-1 text-destructive">Not sent</p>
              )}
            </div>
          ))}
          <p className="min-h-6 text-muted-foreground" aria-live="polite">
            {partner.typing
              ? `${partner.alias} is typing…`
              : partner.quiet
                ? `${partner.alias} may have stepped away.`
                : ''}
          </p>
        </div>
      </div>

      <footer className="border-t bg-card">
        <div className="mx-auto max-w-3xl px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          {status && (
            <p role="status" className="mb-3 text-destructive">
              {status}
            </p>
          )}
          {ended ? (
            <div className="flex flex-wrap items-center gap-3 py-2">
              <p className="flex-1 basis-60 text-lg font-semibold">
                {reported
                  ? 'Reported. The chat is over.'
                  : ended === 'you'
                    ? 'You ended the chat.'
                    : ended === 'partner'
                      ? `${partner.alias} ended the chat.`
                      : `${partner.alias} lost their connection.`}
              </p>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => attempt(controls.leave)}
                className="h-12 px-5 text-base"
              >
                Done
              </Button>
              <Button
                disabled={busy}
                onClick={() => attempt(controls.next)}
                className="h-12 px-5 text-base"
              >
                Find someone else
              </Button>
            </div>
          ) : (
            <Composer
              onSend={(body) => {
                pinned.current = true
                setError(null)
                controls.send(body)
              }}
              onTyping={controls.noteTyping}
            />
          )}
        </div>
      </footer>

      <PlaceDialog
        open={placing && !ended}
        onOpenChange={setPlacing}
        onShow={controls.show}
      />
      <ReportDialog
        alias={partner.alias}
        open={reporting}
        onOpenChange={setReporting}
        onReport={async (reason) => {
          await controls.report(reason)
          setReported(true)
        }}
      />
    </main>
  )
}

function Message({
  message,
  partner,
}: {
  message: ChatMessage
  partner: string
}) {
  if (message.kind !== 'text') {
    return (
      <p className="py-1 text-muted-foreground">
        {message.mine ? 'You' : partner}{' '}
        {message.kind === 'shown' ? 'showed' : 'hid'}{' '}
        {message.mine ? 'your' : 'their'} location.
      </p>
    )
  }
  return (
    <div className={cn('flex', message.mine && 'justify-end')}>
      <span className="sr-only">{message.mine ? 'You' : partner}:</span>
      <Bubble mine={message.mine} body={message.body} />
    </div>
  )
}

/** Links stay plain text: following one would hand over your IP address. */
function Bubble({
  mine,
  faded,
  body,
}: {
  mine: boolean
  faded?: boolean
  body: string
}) {
  return (
    <p
      dir="auto"
      className={cn(
        'w-fit max-w-[85%] rounded-xl px-4 py-2.5 text-lg wrap-anywhere whitespace-pre-wrap sm:max-w-[75%]',
        mine
          ? 'rounded-br-sm bg-primary text-primary-foreground'
          : 'rounded-bl-sm bg-sun-soft',
        faded && 'opacity-60',
      )}
    >
      {body}
    </p>
  )
}
