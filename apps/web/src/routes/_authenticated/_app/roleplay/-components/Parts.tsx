import type { FortUnit } from '@fortress/db-drizzle'
import { cn } from '@fortress/ui'
import { Link } from '@tanstack/react-router'
import type * as React from 'react'

import { useDfAssets } from '~/lib/df-assets'
import { CreatureSprite } from '~/lib/df-assets/components'
import type { TieTone } from '~/lib/fortress/people/scenes'
import { firstName } from '~/lib/fortress/people/units'

/** A dwarf as the game draws them, on a quiet tile; their initial when the sprites are not extracted. */
export const Portrait = ({
  unit,
  size = 48,
  className,
}: {
  unit: FortUnit
  size?: number
  className?: string
}) => {
  const index = useDfAssets()
  return (
    <span
      className={cn(
        'relative grid shrink-0 place-items-center rounded-md bg-muted/60 ring-1 ring-border',
        className,
      )}
      style={{ width: size + 12, height: size + 12 }}
      aria-hidden
    >
      {index ? (
        <CreatureSprite unit={unit} size={size} />
      ) : (
        <span className="font-medium text-muted-foreground" style={{ fontSize: size * 0.42 }}>
          {firstName(unit).charAt(0)}
        </span>
      )}
    </span>
  )
}

export const TONE_DOT: Record<TieTone, string> = {
  good: 'bg-emerald-500',
  bad: 'bg-red-500',
  neutral: 'bg-muted-foreground/50',
}

export const ToneDot = ({ tone, className }: { tone: TieTone; className?: string }) => (
  <span
    className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', TONE_DOT[tone], className)}
    aria-hidden
  />
)

/** The cast's sprites in a row, overlapping a little, for a thread or a log entry. */
export const CastFaces = ({
  units,
  size = 24,
  className,
}: {
  units: FortUnit[]
  size?: number
  className?: string
}) => {
  if (!units.length) return null
  return (
    <span className={cn('flex items-center', className)}>
      {units.map((u, i) => (
        <Portrait
          key={u.id}
          unit={u}
          size={size}
          className={cn(i > 0 && '-ml-2', 'bg-background')}
        />
      ))}
      <span className="ml-2 min-w-0 truncate text-sm text-muted-foreground">
        {listNames(units)}
      </span>
    </span>
  )
}

export function listNames(units: FortUnit[]): string {
  const names = units.map(firstName)
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** What the model wrote is a reading of the facts, and says so. */
export const FictionNote = ({ model }: { model?: string | null }) => (
  <p className="text-xs text-muted-foreground italic">
    {model ? `${model} wrote this` : 'Written'} from what the game records about them. A reading,
    not the record.
  </p>
)

const LAYOUTS = [
  { to: '/roleplay', label: 'Scenes waiting' },
  { to: '/roleplay/tabs', label: 'Four tabs' },
  { to: '/roleplay/web', label: 'Web of ties' },
] as const

/** The three layouts of the page, side by side to compare; the cast travels along. */
export const LayoutSwitch = ({
  current,
  cast,
}: {
  current: (typeof LAYOUTS)[number]['to']
  cast?: string
}) => (
  <nav aria-label="Layout" className="flex items-center gap-1">
    {LAYOUTS.map((layout) => (
      <Link
        key={layout.to}
        to={layout.to}
        search={cast ? { cast } : {}}
        aria-current={layout.to === current ? 'page' : undefined}
        className={cn(
          'rounded-full border px-3 py-1 text-sm whitespace-nowrap transition-colors hover:bg-accent',
          layout.to === current &&
            'border-primary bg-primary text-primary-foreground hover:bg-primary/90',
        )}
      >
        {layout.label}
      </Link>
    ))}
  </nav>
)

/** A labelled part inside a band: a small heading, then its body. */
export const Part = ({
  title,
  action,
  className,
  children,
}: {
  title: React.ReactNode
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}) => (
  <div className={cn('flex flex-col gap-2', className)}>
    <div className="flex items-baseline justify-between gap-3">
      <h3 className="text-sm font-medium">{title}</h3>
      {action}
    </div>
    {children}
  </div>
)
