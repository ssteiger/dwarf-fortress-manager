import type { FortUnit } from '@fortress/db-drizzle'
import { Skeleton, cn } from '@fortress/ui'
import * as React from 'react'

import { stableHash } from '~/lib/fortress/people/dossier'
import { firstName } from '~/lib/fortress/people/units'
import type { FortBond } from '~/lib/fortress/server/units'
import { Portrait } from './Parts'

type EdgeGroup = FortBond['group']

interface Edge {
  a: number
  b: number
  group: EdgeGroup
  label: string
}

const EDGE_CLASS: Record<EdgeGroup, string> = {
  family: 'stroke-sky-500',
  friends: 'stroke-emerald-500',
  foes: 'stroke-red-500',
}

const LEGEND: { group: EdgeGroup; label: string; dot: string }[] = [
  { group: 'family', label: 'Family', dot: 'bg-sky-500' },
  { group: 'friends', label: 'Friends', dot: 'bg-emerald-500' },
  {
    group: 'foes',
    label: 'Grudges and dislike',
    dot: 'h-0 border-t-2 border-dashed border-red-500',
  },
]

const RANK: Record<EdgeGroup, number> = { family: 0, foes: 1, friends: 2 }

/** One undirected edge per pair: family wins, then a grudge on either side, then friendship. */
function edgesOf(bonds: FortBond[], ids: Set<number>, byId: Map<number, FortUnit>): Edge[] {
  const pairs = new Map<string, Edge>()
  for (const bond of bonds) {
    if (!ids.has(bond.from) || !ids.has(bond.to)) continue
    const [a, b] = bond.from < bond.to ? [bond.from, bond.to] : [bond.to, bond.from]
    const key = `${a}-${b}`
    const had = pairs.get(key)
    const from = byId.get(bond.from)
    const to = byId.get(bond.to)
    const label = `${from ? firstName(from) : '?'} → ${to ? firstName(to) : '?'}: ${bond.label}`
    if (!had) pairs.set(key, { a, b, group: bond.group, label })
    else if (RANK[bond.group] < RANK[had.group])
      pairs.set(key, { a, b, group: bond.group, label: `${label}\n${had.label}` })
    else had.label = `${had.label}\n${label}`
  }
  return [...pairs.values()]
}

/** A force layout, seeded from the ids, so the same fortress draws the same web. 0 to 1 on both axes. */
function layout(ids: number[], edges: Edge[]): Map<number, { x: number; y: number }> {
  const n = ids.length
  const pos = ids.map((id, i) => {
    const angle = (i / Math.max(1, n)) * Math.PI * 2 + (stableHash(String(id)) % 100) / 100
    const r = 0.3 + ((stableHash(`r${id}`) % 100) / 100) * 0.15
    return { x: 0.5 + Math.cos(angle) * r, y: 0.5 + Math.sin(angle) * r }
  })
  const index = new Map(ids.map((id, i) => [id, i]))
  const links = edges
    .map((e) => [index.get(e.a), index.get(e.b)] as const)
    .filter((l): l is readonly [number, number] => l[0] !== undefined && l[1] !== undefined)
  const k = Math.sqrt(1 / Math.max(1, n)) * 1.5
  let temp = 0.1
  for (let step = 0; step < 300; step++) {
    const disp = pos.map(() => ({ x: 0, y: 0 }))
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const dx = pos[i].x - pos[j].x
        const dy = pos[i].y - pos[j].y
        const d = Math.max(0.005, Math.hypot(dx, dy))
        const f = (k * k) / d
        disp[i].x += (dx / d) * f
        disp[i].y += (dy / d) * f
        disp[j].x -= (dx / d) * f
        disp[j].y -= (dy / d) * f
      }
    for (const [i, j] of links) {
      const dx = pos[i].x - pos[j].x
      const dy = pos[i].y - pos[j].y
      const d = Math.max(0.005, Math.hypot(dx, dy))
      const f = (d * d) / k
      disp[i].x -= (dx / d) * f
      disp[i].y -= (dy / d) * f
      disp[j].x += (dx / d) * f
      disp[j].y += (dy / d) * f
    }
    for (let i = 0; i < n; i++) {
      // A gentle pull to the middle keeps loners from drifting off.
      disp[i].x += (0.5 - pos[i].x) * 0.2
      disp[i].y += (0.5 - pos[i].y) * 0.2
      const d = Math.max(0.0001, Math.hypot(disp[i].x, disp[i].y))
      pos[i].x += (disp[i].x / d) * Math.min(d, temp)
      pos[i].y += (disp[i].y / d) * Math.min(d, temp)
    }
    temp *= 0.985
  }
  const xs = pos.map((p) => p.x)
  const ys = pos.map((p) => p.y)
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ]
  const pad = 0.06
  const out = pos.map((p) => ({
    x: pad + ((p.x - minX) / Math.max(0.001, maxX - minX)) * (1 - 2 * pad),
    y: pad + ((p.y - minY) / Math.max(0.001, maxY - minY)) * (1 - 2 * pad),
  }))
  // Push apart any two that would overlap on screen, a few rounds.
  for (let round = 0; round < 60; round++) {
    let moved = false
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const dx = out[i].x - out[j].x
        const dy = out[i].y - out[j].y
        const d = Math.hypot(dx, dy)
        if (d >= MIN_GAP) continue
        moved = true
        const push = (MIN_GAP - d) / 2 + 0.0005
        const ux = d > 0 ? dx / d : Math.cos(i + j)
        const uy = d > 0 ? dy / d : Math.sin(i + j)
        out[i].x += ux * push
        out[i].y += uy * push
        out[j].x -= ux * push
        out[j].y -= uy * push
      }
    for (const p of out) {
      p.x = Math.min(1 - pad / 2, Math.max(pad / 2, p.x))
      p.y = Math.min(1 - pad / 2, Math.max(pad / 2, p.y))
    }
    if (!moved) break
  }
  return new Map(ids.map((id, i) => [id, out[i]]))
}

/** The least distance between two dwarves in the web, as a share of its width and height. */
const MIN_GAP = 0.075

/**
 * The fortress as a web of who is kin to, fond of or set against whom, from
 * the citizens' own sheets. Click a dwarf to put them on stage, or take them off.
 */
export const TieWeb = ({
  citizens,
  bonds,
  loading,
  cast,
  highlight,
  onToggle,
  className,
}: {
  citizens: FortUnit[]
  bonds: FortBond[]
  loading: boolean
  cast: number[]
  /** Dwarves in a thread right now, drawn a little stronger. */
  highlight: Set<number>
  onToggle: (id: number) => void
  className?: string
}) => {
  const [everyone, setEveryone] = React.useState(false)
  const [hover, setHover] = React.useState<number | null>(null)
  const byId = React.useMemo(() => new Map(citizens.map((u) => [u.id, u])), [citizens])
  const allIds = React.useMemo(() => new Set(citizens.map((u) => u.id)), [citizens])
  const allEdges = React.useMemo(() => edgesOf(bonds, allIds, byId), [bonds, allIds, byId])
  const tied = React.useMemo(() => {
    const out = new Set<number>()
    for (const e of allEdges) out.add(e.a).add(e.b)
    return out
  }, [allEdges])
  const shownIds = React.useMemo(
    () =>
      citizens
        .map((u) => u.id)
        .filter((id) => everyone || tied.has(id) || cast.includes(id) || highlight.has(id))
        .sort((a, b) => a - b),
    [citizens, everyone, tied, cast, highlight],
  )
  const shownKey = shownIds.join(',')
  const edges = React.useMemo(() => {
    const shown = new Set(shownIds)
    return allEdges.filter((e) => shown.has(e.a) && shown.has(e.b))
  }, [allEdges, shownIds])
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key stands for the ids
  const positions = React.useMemo(() => layout(shownIds, edges), [shownKey, edges])
  const onStage = new Set(cast)
  const focus = hover !== null ? new Set([hover]) : onStage
  const touches = (e: Edge) => focus.has(e.a) || focus.has(e.b)
  const between = (e: Edge) => onStage.has(e.a) && onStage.has(e.b)
  const showNames = shownIds.length <= 36
  const near = new Set<number>()
  for (const e of edges) if (touches(e)) near.add(e.a).add(e.b)

  return (
    <section aria-labelledby="tie-web" className={cn('flex min-w-0 flex-col gap-3 p-4', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="tie-web" className="text-base leading-none font-medium">
            The web of ties
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Who is kin to, fond of or set against whom, from their own sheets. Click a dwarf to put
            them on stage.
          </p>
        </div>
        <div className="flex items-center gap-1">
          {(
            [
              [false, `With ties (${tied.size})`],
              [true, `Everyone (${citizens.length})`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={everyone === value}
              onClick={() => setEveryone(value)}
              className={cn(
                'rounded-full border px-3 py-1 text-sm transition-colors hover:bg-accent',
                everyone === value &&
                  'border-primary bg-primary text-primary-foreground hover:bg-primary/90',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        {LEGEND.map((l) => (
          <li key={l.group} className="flex items-center gap-1.5">
            <span className={cn('h-1 w-5 rounded-full', l.dot)} aria-hidden />
            {l.label}
          </li>
        ))}
      </ul>
      {loading ? (
        <Skeleton className="h-[480px] w-full" />
      ) : !shownIds.length ? (
        <p className="text-sm text-muted-foreground">
          No citizen’s sheet records a tie to another on the map yet.
        </p>
      ) : (
        <div className="relative h-[min(72vh,760px)] min-h-[440px] w-full rounded-md bg-muted/30 ring-1 ring-border">
          <svg
            className="absolute inset-0 size-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {edges.map((e) => {
              const a = positions.get(e.a)
              const b = positions.get(e.b)
              if (!a || !b) return null
              const strong = between(e) || (hover !== null && touches(e))
              const mid = !strong && touches(e)
              return (
                <line
                  key={`${e.a}-${e.b}`}
                  x1={a.x * 100}
                  y1={a.y * 100}
                  x2={b.x * 100}
                  y2={b.y * 100}
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                  className={cn(
                    EDGE_CLASS[e.group],
                    'transition-[opacity,stroke-width] duration-300',
                    strong
                      ? 'opacity-100'
                      : mid
                        ? 'opacity-70'
                        : focus.size
                          ? 'opacity-15'
                          : 'opacity-45',
                  )}
                  strokeWidth={strong ? 3 : mid ? 2 : 1.25}
                  strokeDasharray={e.group === 'foes' ? '5 4' : undefined}
                >
                  <title>{e.label}</title>
                </line>
              )
            })}
          </svg>
          {shownIds.map((id) => {
            const unit = byId.get(id)
            const p = positions.get(id)
            if (!unit || !p) return null
            const staged = onStage.has(id)
            const dim = focus.size > 0 && !focus.has(id) && !near.has(id)
            return (
              <button
                key={id}
                type="button"
                onClick={() => onToggle(id)}
                onMouseEnter={() => setHover(id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(id)}
                onBlur={() => setHover(null)}
                aria-pressed={staged}
                aria-label={`${staged ? 'Take off stage' : 'Put on stage'}: ${unit.readable}, ${unit.profession}`}
                title={`${unit.readable}, ${unit.profession}`}
                className={cn(
                  'group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 rounded-md outline-none transition-[opacity,transform] duration-300 ease-out focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  dim && 'opacity-35',
                  staged && 'z-10 scale-110',
                )}
                style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
              >
                <Portrait
                  unit={unit}
                  size={staged ? 28 : 20}
                  className={cn(
                    'bg-background transition-shadow',
                    staged && 'ring-2 ring-primary',
                    !staged && highlight.has(id) && 'ring-2 ring-amber-500/70',
                  )}
                />
                {showNames || staged || hover === id || highlight.has(id) ? (
                  <span
                    className={cn(
                      'max-w-24 truncate rounded bg-background/85 px-1 text-[11px] leading-tight',
                      staged ? 'font-medium text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {firstName(unit)}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        A ring marks the dwarves on stage; an amber ring, someone in a scene waiting to be played.
      </p>
    </section>
  )
}
