import type { FortUnit } from '@fortress/db-drizzle'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as React from 'react'
import { toast } from 'sonner'

import { useFortOverview, useFortUnits } from '~/lib/fortress/client/queries'
import { isLiving } from '~/lib/fortress/format'
import { meetablePool } from '~/lib/fortress/people/scenes'
import { getCastReading, getRoleplayBoard, getVoiceStatus } from '~/lib/fortress/server/roleplay'
import {
  type LogEntry,
  type LogKind,
  addRoleplayLog,
  deleteRoleplayLog,
  getRoleplayLog,
  updateRoleplayLog,
} from '~/lib/fortress/server/roleplayLog'
import { gameTimeOf } from '~/lib/fortress/time'

export const MAX_CAST = 6

/** The cast as it rides in the address, so it survives a switch between layouts: "12-40-7". */
export interface RoleplaySearch {
  cast?: string
}

export function readRoleplaySearch(raw: Record<string, unknown>): RoleplaySearch {
  return typeof raw.cast === 'string' && /^\d+(-\d+)*$/.test(raw.cast) ? { cast: raw.cast } : {}
}

export function parseCast(cast: string | undefined): number[] {
  return cast ? [...new Set(cast.split('-').map(Number))].slice(0, MAX_CAST) : []
}

export function castParam(ids: number[]): string | undefined {
  return ids.length ? ids.slice(0, MAX_CAST).join('-') : undefined
}

export interface CastControls {
  ids: number[]
  set: (ids: number[]) => void
  toggle: (id: number) => void
  add: (id: number) => void
  remove: (id: number) => void
}

/** Cast state over the route's `cast` search param. */
export function useCastControls(ids: number[], write: (ids: number[]) => void): CastControls {
  return React.useMemo(
    () => ({
      ids,
      set: (next) => write(next.slice(0, MAX_CAST)),
      add: (id) => {
        if (ids.includes(id)) return
        if (ids.length >= MAX_CAST) {
          toast.error(`A scene holds ${MAX_CAST} at most. Take someone out first.`)
          return
        }
        write([...ids, id])
      },
      remove: (id) => write(ids.filter((x) => x !== id)),
      toggle: (id) => {
        if (ids.includes(id)) write(ids.filter((x) => x !== id))
        else if (ids.length >= MAX_CAST)
          toast.error(`A scene holds ${MAX_CAST} at most. Take someone out first.`)
        else write([...ids, id])
      },
    }),
    [ids, write],
  )
}

/** The fortress as the role play pages read it. */
export function useRoleplayBase() {
  const overview = useFortOverview()
  const unitsQuery = useFortUnits()
  const state = overview.data?.state ?? null
  const now = gameTimeOf(state)
  const units = unitsQuery.data?.units ?? NO_UNITS
  const byId = React.useMemo(() => new Map(units.map((u) => [u.id, u])), [units])
  const citizens = React.useMemo(
    () =>
      units
        .filter((u) => isLiving(u) && u.flags.includes('citizen'))
        .sort((a, b) => (a.nickname || a.name).localeCompare(b.nickname || b.name)),
    [units],
  )
  const pool = React.useMemo(() => meetablePool(units), [units])
  return { overview, unitsQuery, state, now, units, byId, citizens, pool }
}

const NO_UNITS: FortUnit[] = []

export function useRoleplayBoard() {
  return useQuery({
    queryKey: ['fort', 'roleplay-board'],
    queryFn: () => getRoleplayBoard(),
    staleTime: 30_000,
  })
}

export function useCastReading(ids: number[]) {
  return useQuery({
    queryKey: ['fort', 'cast', ids.join('-')],
    queryFn: () => getCastReading({ data: { unitIds: ids } }),
    enabled: ids.length > 0,
    staleTime: 60_000,
  })
}

export function useVoiceStatus() {
  return useQuery({
    queryKey: ['fort', 'voice-status'],
    queryFn: () => getVoiceStatus(),
    staleTime: Number.POSITIVE_INFINITY,
  })
}

const LOG_KEY = ['fort', 'roleplay-log']

export function useRoleplayLog() {
  const client = useQueryClient()
  const query = useQuery({ queryKey: LOG_KEY, queryFn: () => getRoleplayLog() })
  const put = (entry: LogEntry) =>
    client.setQueryData<LogEntry[]>(LOG_KEY, (list = []) =>
      list.some((e) => e.id === entry.id)
        ? list.map((e) => (e.id === entry.id ? entry : e))
        : [entry, ...list],
    )
  const add = useMutation({
    mutationFn: (input: { kind: LogKind; title?: string; body: string; unitIds?: number[] }) =>
      addRoleplayLog({ data: input }),
    onSuccess: (entry) => {
      put(entry)
      toast.success('Added to your role play log')
    },
    onError: (error) => toast.error(error.message),
  })
  const update = useMutation({
    mutationFn: (input: { id: number; title: string; body: string }) =>
      updateRoleplayLog({ data: input }),
    onSuccess: put,
    onError: (error) => toast.error(error.message),
  })
  const remove = useMutation({
    mutationFn: (id: number) => deleteRoleplayLog({ data: { id } }),
    onSuccess: ({ id }) =>
      client.setQueryData<LogEntry[]>(LOG_KEY, (list = []) => list.filter((e) => e.id !== id)),
    onError: (error) => toast.error(error.message),
  })
  return { query, add, update, remove }
}

export type RoleplayLog = ReturnType<typeof useRoleplayLog>
