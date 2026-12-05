import type { FortUnit } from '@fortress/db-drizzle'
import { Input, cn } from '@fortress/ui'
import { CheckIcon } from 'lucide-react'
import * as React from 'react'

import { firstName } from '~/lib/fortress/people/units'
import { Portrait } from './Parts'

/** Every citizen in a column to cast from; those on stage are marked. */
export const Roster = ({
  citizens,
  cast,
  onToggle,
  className,
}: {
  citizens: FortUnit[]
  cast: number[]
  onToggle: (id: number) => void
  className?: string
}) => {
  const [query, setQuery] = React.useState('')
  const q = query.trim().toLowerCase()
  const shown = q
    ? citizens.filter((u) =>
        [u.nickname, u.name, u.readable, u.profession].some((s) => s?.toLowerCase().includes(q)),
      )
    : citizens
  return (
    <aside
      aria-label="Citizens to cast"
      className={cn('flex min-w-0 flex-col gap-2 p-4', className)}
    >
      <h2 className="text-base leading-none font-medium">
        Citizens{' '}
        <span className="text-sm font-normal text-muted-foreground tabular-nums">
          {citizens.length}
        </span>
      </h2>
      <p className="text-sm text-muted-foreground">Click to put someone on stage.</p>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Find by name or trade"
        aria-label="Find a citizen"
        className="h-8"
      />
      <ul className="-mx-2 flex max-h-[70vh] flex-col overflow-y-auto">
        {shown.map((unit) => {
          const on = cast.includes(unit.id)
          return (
            <li key={unit.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(unit.id)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent',
                  on && 'bg-accent',
                )}
              >
                <Portrait unit={unit} size={20} className="bg-background" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={cn('truncate text-sm', on && 'font-medium')}>
                    {firstName(unit)}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">{unit.profession}</span>
                </span>
                {on ? <CheckIcon className="size-4 shrink-0 text-primary" aria-hidden /> : null}
              </button>
            </li>
          )
        })}
        {!shown.length ? (
          <li className="px-2 py-1.5 text-sm text-muted-foreground">No citizen by that name.</li>
        ) : null}
      </ul>
    </aside>
  )
}
