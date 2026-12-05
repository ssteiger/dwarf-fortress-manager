import { postgres_db, schema } from '@fortress/db-drizzle'
import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq } from 'drizzle-orm'

import { requireSignedInUser } from '~/lib/utils/supabase/server'
import { currentState } from './fortState'

/*
 * The player's role play log for the loaded fortress: scenes they played,
 * what the dwarves said and their own telling, each dated in game time.
 */

export type LogKind = 'scene' | 'voice' | 'note'

export interface LogEntry {
  id: number
  kind: LogKind
  title: string
  body: string
  unitIds: number[]
  gameYear: number | null
  gameTick: number | null
  createdAt: string
  updatedAt: string
}

const MAX_TITLE = 200
const MAX_BODY = 20_000
const MAX_UNITS = 12
const MAX_ENTRIES = 300
const KINDS = new Set<LogKind>(['scene', 'voice', 'note'])

const requireUser = async () => (await requireSignedInUser('Sign in to keep a role play log')).id

async function fortress() {
  const world = (await currentState())?.world ?? null
  return {
    key: world ? `${world.save_dir}:${world.site_id}` : null,
    year: typeof world?.year === 'number' ? world.year : null,
    tick: typeof world?.tick === 'number' ? world.tick : null,
  }
}

const L = schema.fort_roleplay_log
const COLUMNS = {
  id: L.id,
  kind: L.kind,
  title: L.title,
  body: L.body,
  unitIds: L.unit_ids,
  gameYear: L.game_year,
  gameTick: L.game_tick,
  createdAt: L.created_at,
  updatedAt: L.updated_at,
}

function cleanIds(ids: unknown): number[] {
  if (!Array.isArray(ids)) return []
  return [...new Set(ids.filter((id): id is number => Number.isSafeInteger(id) && id >= 0))].slice(
    0,
    MAX_UNITS,
  )
}

/** The log for the loaded fortress, newest first. */
export const getRoleplayLog = createServerFn({ method: 'GET' }).handler(
  async (): Promise<LogEntry[]> => {
    const userId = await requireUser()
    const fort = await fortress()
    if (!fort.key) return []
    return postgres_db
      .select(COLUMNS)
      .from(L)
      .where(and(eq(L.user_id, userId), eq(L.fort_key, fort.key)))
      .orderBy(desc(L.created_at), desc(L.id))
      .limit(MAX_ENTRIES)
  },
)

export const addRoleplayLog = createServerFn({ method: 'POST' })
  .inputValidator(
    (input: { kind: LogKind; title?: string; body: string; unitIds?: number[] }) => input,
  )
  .handler(async ({ data }): Promise<LogEntry> => {
    const userId = await requireUser()
    const fort = await fortress()
    if (!fort.key) throw new Error('No fortress has been loaded yet')
    const body = (data.body ?? '').slice(0, MAX_BODY)
    if (!body.trim()) throw new Error('Write something first')
    const [row] = await postgres_db
      .insert(L)
      .values({
        user_id: userId,
        fort_key: fort.key,
        game_year: fort.year,
        game_tick: fort.tick,
        kind: KINDS.has(data.kind) ? data.kind : 'note',
        title: (data.title ?? '').trim().slice(0, MAX_TITLE),
        body,
        unit_ids: cleanIds(data.unitIds),
      })
      .returning(COLUMNS)
    return row
  })

export const updateRoleplayLog = createServerFn({ method: 'POST' })
  .inputValidator((input: { id: number; title: string; body: string }) => input)
  .handler(async ({ data }): Promise<LogEntry> => {
    const userId = await requireUser()
    const body = (data.body ?? '').slice(0, MAX_BODY)
    if (!body.trim()) throw new Error('An entry cannot be empty. Remove it instead.')
    const [row] = await postgres_db
      .update(L)
      .set({
        title: (data.title ?? '').trim().slice(0, MAX_TITLE),
        body,
        updated_at: new Date().toISOString(),
      })
      .where(and(eq(L.id, data.id), eq(L.user_id, userId)))
      .returning(COLUMNS)
    if (!row) throw new Error('That entry is gone')
    return row
  })

export const deleteRoleplayLog = createServerFn({ method: 'POST' })
  .inputValidator((input: { id: number }) => input)
  .handler(async ({ data }): Promise<{ id: number }> => {
    const userId = await requireUser()
    await postgres_db.delete(L).where(and(eq(L.id, data.id), eq(L.user_id, userId)))
    return { id: data.id }
  })
