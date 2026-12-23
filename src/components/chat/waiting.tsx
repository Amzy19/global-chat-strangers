import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'

export function Waiting({
  online,
  offline,
  onCancel,
}: {
  online: number
  offline: boolean
  onCancel: () => void
}) {
  const [slow, setSlow] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 20_000)
    return () => clearTimeout(timer)
  }, [])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.origin)
      setCopied(true)
    } catch {
      window.prompt('Copy this link', location.origin)
    }
  }

  return (
    <main className="flex min-h-dvh flex-col bg-sun px-5 py-6 sm:px-8">
      <p className="font-display text-xl font-bold">Elsewhere</p>
      <div className="my-auto max-w-3xl py-12">
        <h1 className="font-display text-4xl font-bold tracking-tight sm:text-6xl">
          Looking for someone
        </h1>
        <div aria-hidden className="mt-8 h-10 max-w-xl sm:h-14">
          <div className="searching-ink h-full rounded-md bg-foreground" />
        </div>
        <div role="status" className="mt-8 max-w-xl space-y-3 text-lg">
          {offline ? (
            <p>The connection dropped. Trying again…</p>
          ) : online > 0 ? (
            <p>
              {online === 1
                ? '1 other person is on Elsewhere.'
                : `${online} other people are on Elsewhere.`}{' '}
              We try someone in another country first.
            </p>
          ) : (
            <p>Nobody else is on Elsewhere at the moment.</p>
          )}
          {slow && (
            <p>
              You can leave this tab open. Its title changes when someone
              arrives.
            </p>
          )}
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={onCancel} className="h-12 px-6 text-base">
            Stop looking
          </Button>
          {slow && (
            <Button
              variant="outline"
              onClick={copyLink}
              className="h-12 border-foreground bg-transparent px-6 text-base shadow-none hover:bg-foreground/10"
            >
              {copied ? 'Link copied' : 'Copy a link to invite someone'}
            </Button>
          )}
        </div>
      </div>
    </main>
  )
}
