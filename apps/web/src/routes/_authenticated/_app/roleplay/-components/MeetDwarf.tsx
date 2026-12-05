import type { FortUnit } from '@fortress/db-drizzle'
import { Button, Skeleton, cn } from '@fortress/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRightIcon, ShuffleIcon, UsersRoundIcon } from 'lucide-react'
import type * as React from 'react'

import { useFortUnit } from '~/lib/fortress/client/queries'
import {
  characterSheet,
  needLevel,
  needWant,
  personName,
  relations,
  storyHooks,
} from '~/lib/fortress/people/character'
import { emotionTone, thoughtPhrase } from '~/lib/fortress/people/thoughts'
import { firstName, pronouns } from '~/lib/fortress/people/units'
import { getUnitSketch } from '~/lib/fortress/server/roleplay'
import { type GameTime, gameAgo } from '~/lib/fortress/time'
import { MoodBadge } from '../../fortress/-components/FortChrome'
import { FictionNote, Part, Portrait, ToneDot } from './Parts'

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const Lines = ({
  items,
}: { items: { key: string; text: React.ReactNode; tone?: 'good' | 'bad' | 'neutral' }[] }) => (
  <ul className="flex flex-col gap-1 text-sm">
    {items.map((item) => (
      <li key={item.key} className="flex gap-2">
        <ToneDot tone={item.tone ?? 'neutral'} />
        <span className="min-w-0 flex-1 text-pretty">{item.text}</span>
      </li>
    ))}
  </ul>
)

/**
 * One dwarf, read as a person: what is on their mind, who they are, their
 * people and the loose threads in their life. `bare` drops the portrait row,
 * for when the stage already shows it.
 */
export const MeetDwarf = ({
  unitId,
  now,
  bare,
  onCast,
  onNext,
  className,
}: {
  unitId: number
  now: GameTime | null
  bare?: boolean
  onCast?: (unit: FortUnit) => void
  onNext?: () => void
  className?: string
}) => {
  const query = useFortUnit(unitId)
  const unit = query.data?.unit ?? null
  const sketch = useQuery({
    queryKey: ['fort', 'sketch', unitId],
    queryFn: () => getUnitSketch({ data: { unitId } }),
    staleTime: 30 * 60_000,
  })
  if (!unit)
    return (
      <div className={cn('flex flex-col gap-3', className)}>
        {query.isLoading ? (
          <>
            <Skeleton className="h-16 w-64" />
            <Skeleton className="h-24 w-full" />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            They are not in the last read of the game.
          </p>
        )}
      </div>
    )

  const sheet = unit.sheet && !unit.sheet.error ? unit.sheet : null
  const character = characterSheet(unit, sheet)
  const p = pronouns(unit)
  const name = firstName(unit)
  const thoughts = (unit.thoughts ?? []).slice(0, bare ? 2 : 4).map((t, i) => {
    const ago = gameAgo({ year: t[3], tick: t[4] }, now)
    return {
      key: `t${i}`,
      tone: emotionTone(t[1]),
      text: `${capitalize(p.they)} ${thoughtPhrase(t[0], t[1], unit)}${ago ? ` ${ago}` : ''}.`,
    }
  })
  const longings = (sheet?.needs ?? [])
    .filter((n) => n[1] < -999)
    .slice(0, 3)
    .map((n) => ({
      key: `n${n[0]}`,
      tone: needLevel(n[1]).standing === 'danger' ? ('bad' as const) : ('neutral' as const),
      text: `Longs to ${needWant(n, unit)} (${needLevel(n[1]).label.toLowerCase()}).`,
    }))
  const who = [
    ...character.temperament
      .slice(0, 3)
      .map((t, i) => ({ key: `temp${i}`, text: `${capitalize(p.they)} ${t}.` })),
    ...character.holds
      .slice(0, 2)
      .map((t, i) => ({ key: `hold${i}`, text: `${capitalize(p.they)} ${t}.` })),
    ...character.scorns
      .slice(0, 1)
      .map((t, i) => ({ key: `scorn${i}`, text: `${capitalize(p.they)} ${t}.` })),
    ...character.dreams.map((t, i) => ({
      key: `dream${i}`,
      text: `${capitalize(p.they)} ${t}.`,
      tone: 'good' as const,
    })),
  ]
  const people = sheet
    ? relations(sheet)
        .filter((r) => r.group !== 'acquaintances')
        .slice(0, bare ? 4 : 6)
        .map((r) => ({
          key: `p${r.person.hf}`,
          tone: r.tone,
          text: (
            <>
              <span className="text-muted-foreground">{r.label}:</span> {personName(r.person)}
              {r.person.alive ? '' : ' (dead)'}
              {r.detail ? <span className="text-muted-foreground">, {r.detail}</span> : null}
            </>
          ),
        }))
    : []
  const hooks = storyHooks(unit, sheet, now).slice(0, bare ? 0 : 3)

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {bare ? null : (
        <div className="flex flex-wrap items-start gap-4">
          <Portrait unit={unit} size={64} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h3 className="text-xl leading-tight font-medium text-balance">
              {name}
              {unit.nickname ? (
                <span className="ml-2 text-base font-normal text-muted-foreground">
                  {unit.name}
                </span>
              ) : null}
            </h3>
            <p className="text-sm text-muted-foreground">
              {sheet?.custom_profession || unit.profession}, {Math.floor(unit.age)} years
              {unit.positions.length ? ` · ${unit.positions.join(', ')}` : ''}
              {unit.squad ? ` · ${unit.squad}` : ''}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <MoodBadge category={unit.stress_category} />
              <Link
                to="/fortress/citizens/$id"
                params={{ id: String(unit.id) }}
                className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
              >
                Open {p.their} page
                <ArrowRightIcon className="size-3.5" />
              </Link>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {onNext ? (
              <Button size="sm" variant="ghost" className="gap-1.5" onClick={onNext}>
                <ShuffleIcon className="size-3.5" />
                Someone else
              </Button>
            ) : null}
            {onCast ? (
              <Button size="sm" className="gap-1.5" onClick={() => onCast(unit)}>
                <UsersRoundIcon className="size-3.5" />
                Put {p.them} on stage
              </Button>
            ) : null}
          </div>
        </div>
      )}

      {sketch.data?.text ? (
        <div className="flex flex-col gap-1 rounded-md bg-muted/40 px-3 py-2">
          <p className="text-base text-pretty">{sketch.data.text}</p>
          <FictionNote model={sketch.data.model} />
        </div>
      ) : null}

      <div className={cn('grid gap-x-8 gap-y-4', !bare && 'md:grid-cols-2')}>
        {thoughts.length || longings.length ? (
          <Part title="On their mind">
            <Lines items={[...thoughts, ...longings]} />
          </Part>
        ) : null}
        {who.length ? (
          <Part title="Who they are">
            <Lines items={who} />
          </Part>
        ) : null}
        {people.length ? (
          <Part title="Their people">
            <Lines items={people} />
          </Part>
        ) : null}
        {hooks.length ? (
          <Part title="Loose threads">
            <Lines items={hooks.map((h) => ({ key: h.key, text: h.text }))} />
          </Part>
        ) : null}
      </div>
      {!sheet ? (
        <p className="text-sm text-muted-foreground">
          The game has not given a full sheet for {name} yet; the next read may.
        </p>
      ) : null}
    </div>
  )
}
