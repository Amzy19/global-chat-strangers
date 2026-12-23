import { expect, it } from 'vitest'

import { findGiveaway } from './giveaways'

it.each([
  ['write to me at mina@example.org', 'an email address'],
  ['look at https://example.org/me', 'a link'],
  ['call +254 712 345 678', 'a phone number'],
  ['I live at 14 Old Mill Road', 'a street address'],
])('flags %s', (text, kind) => {
  expect(findGiveaway(text)).toBe(kind)
})

it.each(['I was born in 1994', 'It is 2026-12-23 today', '3 cats, 2 dogs'])(
  'lets %s through',
  (text) => {
    expect(findGiveaway(text)).toBeNull()
  },
)
