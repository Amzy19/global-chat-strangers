import type { Config } from '@netlify/functions'
import { sql } from 'drizzle-orm'

import { db } from '../../db/index.js'

export default async () => {
  // Close chats that both people walked away from.
  await db.execute(sql`
    update chats set ended_at = now()
    where ended_at is null and not exists (
      select 1 from sessions s
      where s.id in (chats.a_id, chats.b_id)
        and s.last_seen_at > now() - interval '3 minutes')`)

  await db.execute(sql`
    delete from messages using chats
    where messages.chat_id = chats.id
      and chats.ended_at < now() - interval '10 minutes'`)
  await db.execute(sql`
    update chats set a_place = null, b_place = null
    where ended_at < now() - interval '10 minutes'
      and (a_place is not null or b_place is not null)`)

  // People who closed the tab while waiting still have a country on file.
  await db.execute(sql`
    update sessions set country = null, status = 'idle'
    where status = 'waiting' and last_seen_at < now() - interval '5 minutes'`)

  await db.execute(
    sql`delete from chats where ended_at < now() - interval '1 day'`,
  )
  await db.execute(
    sql`delete from sessions where last_seen_at < now() - interval '1 day'`,
  )
  await db.execute(
    sql`delete from reports where created_at < now() - interval '90 days'`,
  )
}

export const config: Config = { schedule: '*/10 * * * *' }
