const checks: [RegExp, string][] = [
  [/[^\s@]+@[^\s@]+\.[^\s@]{2,}/, 'an email address'],
  [/(https?:\/\/|www\.)\S+/i, 'a link'],
  [/(?:\+|\b)\d(?:[\s().-]*\d){8,}/, 'a phone number'],
  [
    /\b\d{1,5}\s+(?:\p{L}+\s+){1,3}(street|st|road|rd|avenue|ave|lane|ln|drive|dr|boulevard|blvd)\b/iu,
    'a street address',
  ],
]

/** Names the kind of identifying detail a message seems to contain, if any. */
export function findGiveaway(text: string): string | null {
  return checks.find(([pattern]) => pattern.test(text))?.[1] ?? null
}
