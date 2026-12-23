import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { SendHorizontal } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { MESSAGE_MAX } from '@/lib/chat-types'
import { findGiveaway } from '@/lib/giveaways'

export function Composer({
  onSend,
  onTyping,
}: {
  onSend: (body: string) => void
  onTyping: (active: boolean) => void
}) {
  const [draft, setDraft] = useState('')
  const [giveaway, setGiveaway] = useState<string | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)

  function send(confirmed: boolean) {
    const body = draft.trim()
    if (!body) return
    const found = confirmed ? null : findGiveaway(body)
    setGiveaway(found)
    if (found) return
    onSend(body)
    setDraft('')
    field.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent) {
    // While an input method is composing, Enter picks a character.
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return
    event.preventDefault()
    send(false)
  }

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        send(false)
      }}
    >
      {giveaway && (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-sun-soft px-4 py-3"
        >
          <p className="flex-1 basis-56">
            That looks like {giveaway}. It could identify you.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setGiveaway(null)
              field.current?.focus()
            }}
          >
            Edit
          </Button>
          <Button type="button" onClick={() => send(true)}>
            Send anyway
          </Button>
        </div>
      )}
      <div className="flex items-end gap-2">
        <textarea
          ref={field}
          autoFocus
          dir="auto"
          rows={1}
          value={draft}
          maxLength={MESSAGE_MAX}
          aria-label="Message"
          placeholder="Write a message"
          onKeyDown={onKeyDown}
          onChange={(event) => {
            setDraft(event.target.value)
            setGiveaway(null)
            onTyping(event.target.value.trim() !== '')
          }}
          className="field-sizing-content max-h-40 min-h-12 flex-1 resize-none rounded-md border border-input bg-card px-4 py-2.5 text-lg outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
        <Button
          type="submit"
          aria-label="Send"
          disabled={!draft.trim()}
          className="size-12"
        >
          <SendHorizontal className="size-5 rtl:rotate-180" />
        </Button>
      </div>
    </form>
  )
}
