import { useEffect, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { LANGUAGES } from '@/lib/places'
import { LocationBar } from './location-bar'
import { selectClass } from './select-class'

type Props = {
  notice: string | null
  onStart: (language: string) => Promise<void>
}

export function Landing({ notice, onStart }: Props) {
  return (
    <main>
      <section className="bg-sun">
        <div className="mx-auto max-w-content px-5 pt-6 pb-14 sm:px-8 lg:pb-24">
          <p className="font-display text-xl font-bold">Elsewhere</p>
          <div className="mt-12 grid items-end gap-12 lg:mt-20 lg:grid-cols-[1fr_23rem] lg:gap-16">
            <div>
              <h1 className="font-display text-[clamp(2.75rem,8vw,6.25rem)] leading-[1.14] font-bold tracking-[-0.03em] text-balance">
                Talk to a stranger in <StubbornBar />
              </h1>
              <p className="mt-7 max-w-[34rem] text-lg sm:text-xl">
                One-to-one text chat with someone in another part of the world.
                Where you are stays blacked out. Only you can lift the bar.
              </p>
            </div>
            <StartForm notice={notice} onStart={onStart} />
          </div>
        </div>
      </section>

      <ShowDemo />

      <section className="mx-auto max-w-content px-5 pb-20 sm:px-8 sm:pb-28">
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          What happens to what you type
        </h2>
        <dl className="mt-8 grid gap-x-16 sm:grid-cols-2">
          <Fact term="Your name">
            You get a made-up one, new for every chat. There is no account.
          </Fact>
          <Fact term="Your country">
            While you wait, we use the country your connection comes from to
            look for someone elsewhere. It is wiped when you’re matched, and
            your stranger is never told.
          </Fact>
          <Fact term="Your messages">
            Stored while you chat, then erased, usually within half an hour of
            the chat ending.
          </Fact>
          <Fact term="Reported chats">
            If either of you reports a chat, a copy is kept for up to 90 days so
            it can be reviewed.
          </Fact>
        </dl>
      </section>

      <footer className="border-t">
        <p className="mx-auto max-w-content px-5 py-8 text-muted-foreground sm:px-8">
          You must be 18 or older. The bar can’t stop you typing where you live,
          so think before you share details that identify you.
        </p>
      </footer>
    </main>
  )
}

/** The headline bar can be pressed, and refuses. */
function StubbornBar() {
  const [tries, setTries] = useState(0)
  return (
    <button
      type="button"
      onClick={() => setTries((n) => n + 1)}
      aria-label="a hidden location"
      className="inline-block max-w-full rounded-[0.12em] align-bottom focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-foreground"
    >
      <span
        key={tries}
        className={`block rounded-[0.12em] bg-foreground px-[0.2em] pb-[0.14em] leading-[0.78] text-sun ${tries ? 'bar-refuse' : ''}`}
      >
        <span className={tries ? '' : 'invisible'} aria-live="polite">
          no comment
        </span>
      </span>
    </button>
  )
}

function StartForm({ notice, onStart }: Props) {
  const [language, setLanguage] = useState('any')
  const [adult, setAdult] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [online, setOnline] = useState(0)

  useEffect(() => {
    fetch('/api/chat')
      .then((response) => (response.ok ? response.json() : { online: 0 }))
      .then((data: { online: number }) => setOnline(data.online))
      .catch(() => undefined)
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!adult) {
      setError('Confirm that you’re 18 or older to start.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onStart(language)
    } catch (cause) {
      setError((cause as Error).message)
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-5 rounded-xl bg-card p-6"
      noValidate
    >
      {notice && (
        <p role="status" className="rounded-md bg-sun-soft px-3 py-2">
          {notice}
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="language" className="text-base">
          I want to chat in
        </Label>
        <select
          id="language"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          className={selectClass}
        >
          {Object.entries(LANGUAGES).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <Label
        htmlFor="adult"
        className="flex items-center gap-3 py-1 text-base font-normal"
      >
        <Checkbox
          id="adult"
          className="size-5"
          checked={adult}
          aria-invalid={Boolean(error) && !adult}
          onCheckedChange={(checked) => {
            setAdult(checked === true)
            setError(null)
          }}
        />
        I’m 18 or older
      </Label>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        disabled={busy}
        className="h-13 w-full text-lg font-semibold"
      >
        {busy ? 'Starting…' : 'Find a stranger'}
      </Button>
      {online > 0 && (
        <p className="text-muted-foreground">
          {online === 1
            ? '1 person is here right now.'
            : `${online} people are here right now.`}
        </p>
      )}
    </form>
  )
}

const LEVELS = [
  { value: 'nothing', label: 'Nothing', place: null },
  { value: 'continent', label: 'Continent', place: 'South America' },
  { value: 'country', label: 'Country', place: 'Uruguay' },
  { value: 'city', label: 'City and country', place: 'Salto, Uruguay' },
]

function ShowDemo() {
  const [level, setLevel] = useState('nothing')
  const place = LEVELS.find((l) => l.value === level)?.place ?? null

  return (
    <section className="mx-auto grid max-w-content gap-10 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[22rem_1fr] lg:gap-20">
      <div>
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Show as much as you like
        </h2>
        <p className="mt-4 text-lg text-muted-foreground">
          Every chat starts at nothing. Try the choices to see what your
          stranger would see.
        </p>
        <RadioGroup
          value={level}
          onValueChange={setLevel}
          aria-label="How much to show"
          className="mt-6 gap-1"
        >
          {LEVELS.map((l) => (
            <Label
              key={l.value}
              htmlFor={`demo-${l.value}`}
              className="flex min-h-11 items-center gap-3 text-lg font-normal"
            >
              <RadioGroupItem
                id={`demo-${l.value}`}
                value={l.value}
                className="size-5"
              />
              {l.label}
            </Label>
          ))}
        </RadioGroup>
      </div>
      <div className="self-center rounded-xl border bg-card p-6 sm:p-10">
        <p className="text-muted-foreground">Your stranger sees</p>
        <p className="mt-3 font-display text-2xl leading-snug font-bold sm:text-4xl">
          Slow Otter, from{' '}
          <span aria-live="polite">
            <LocationBar place={place} />
          </span>
        </p>
        <p className="mt-8 w-fit max-w-md rounded-xl rounded-bl-sm bg-sun-soft px-4 py-3 text-lg">
          It’s past midnight here and I can’t sleep. What are you having for
          lunch?
        </p>
      </div>
    </section>
  )
}

function Fact({ term, children }: { term: string; children: string }) {
  return (
    <div className="border-t py-6">
      <dt className="text-lg font-semibold">{term}</dt>
      <dd className="mt-1 max-w-[34rem] text-muted-foreground">{children}</dd>
    </div>
  )
}
