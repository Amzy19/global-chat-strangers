import { useMemo, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import type { PlaceInput } from '@/lib/chat-types'
import { CONTINENTS, COUNTRY_CODES, countryName } from '@/lib/places'
import { selectClass } from './select-class'

type Level = PlaceInput['level']

const LEVELS: [Level, string][] = [
  ['continent', 'Continent'],
  ['country', 'Country'],
  ['city', 'City and country'],
]

export function PlaceDialog({
  open,
  onOpenChange,
  onShow,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onShow: (place: PlaceInput) => Promise<void>
}) {
  const [level, setLevel] = useState<Level>('continent')
  const [continent, setContinent] = useState('')
  const [country, setCountry] = useState('')
  const [city, setCity] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const countries = useMemo(
    () =>
      COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort(
        (a, b) => a.name.localeCompare(b.name),
      ),
    [],
  )

  const place: PlaceInput | null =
    level === 'continent'
      ? continent
        ? { level, continent: continent as (typeof CONTINENTS)[number] }
        : null
      : !country
        ? null
        : level === 'country'
          ? { level, country }
          : city.trim()
            ? { level, country, city: city.trim() }
            : null

  const preview =
    place?.level === 'continent'
      ? place.continent
      : place?.level === 'country'
        ? countryName(place.country)
        : place
          ? `${place.city}, ${countryName(place.country)}`
          : null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!place) return
    setBusy(true)
    setError(null)
    try {
      await onShow(place)
      onOpenChange(false)
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            Show your location
          </DialogTitle>
          <DialogDescription className="text-base">
            Only this stranger sees it. You can hide it again, but they may
            remember.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <RadioGroup
            value={level}
            onValueChange={(value) => setLevel(value as Level)}
            aria-label="How much to show"
            className="gap-0"
          >
            {LEVELS.map(([value, label]) => (
              <Label
                key={value}
                htmlFor={`level-${value}`}
                className="flex min-h-11 items-center gap-3 text-base font-normal"
              >
                <RadioGroupItem
                  id={`level-${value}`}
                  value={value}
                  className="size-5"
                />
                {label}
              </Label>
            ))}
          </RadioGroup>

          {level === 'continent' ? (
            <Field id="continent" label="Continent">
              <select
                id="continent"
                value={continent}
                onChange={(event) => setContinent(event.target.value)}
                className={selectClass}
              >
                <option value="">Choose one</option>
                {CONTINENTS.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </Field>
          ) : (
            <Field id="country" label="Country">
              <select
                id="country"
                value={country}
                onChange={(event) => setCountry(event.target.value)}
                className={selectClass}
              >
                <option value="">Choose one</option>
                {countries.map(({ code, name }) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {level === 'city' && (
            <Field id="city" label="City">
              <Input
                id="city"
                value={city}
                maxLength={60}
                autoComplete="off"
                onChange={(event) => setCity(event.target.value)}
                className="h-12 text-base md:text-base"
              />
            </Field>
          )}

          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <Button
            type="submit"
            disabled={!place || busy}
            className="h-12 w-full text-base"
          >
            <span className="truncate">
              {busy ? 'Showing…' : preview ? `Show “${preview}”` : 'Show'}
            </span>
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({
  id,
  label,
  children,
}: {
  id: string
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-base">
        {label}
      </Label>
      {children}
    </div>
  )
}
