import type { FortUnit } from '@fortress/db-drizzle'
import { Skeleton, cn } from '@fortress/ui'
import {
  ArrowRightIcon,
  FlameIcon,
  HeartCrackIcon,
  HeartHandshakeIcon,
  HourglassIcon,
  ShuffleIcon,
  SparkleIcon,
  SunIcon,
  SwordsIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import * as React from 'react'

import { concernGuide } from '~/lib/fortress/advice/guides'
import type { Thread } from '~/lib/fortress/people/scenes'
import { thoughtPhrase } from '~/lib/fortress/people/thoughts'
import { notableThought } from '~/lib/fortress/people/thoughts'
import { unitConcerns } from '~/lib/fortress/people/troubles'
import { firstName, pronouns } from '~/lib/fortress/people/units'
import type { GameTime } from '~/lib/fortress/time'
import { GuideButton } from '../../fortress/-components/Guide'
import { CastFaces, Portrait } from './Parts'

const KIND_ICON: Record<Thread['kind'], React.ComponentType<{ className?: string }>> = {
  mood: SparkleIcon,
  trouble: TriangleAlertIcon,
  grudge: SwordsIcon,
  kindred: HeartHandshakeIcon,
  loss: HeartCrackIcon,
  longing: HourglassIcon,
  life: SunIcon,
}

const KIND_TINT: Record<Thread['tone'], string> = {
  bad: 'text-red-600 dark:text-red-400',
  good: 'text-emerald-600 dark:text-emerald-400',
  neutral: 'text-muted-foreground',
}

/** The trouble behind a thread with its guide and one-click fixes; null when the dwarf is fine now. */
function useThreadGuide(thread: Thread, byId: Map<number, FortUnit>, now: GameTime | null) {
  return React.useMemo(() => {
    if (!thread.concern) return null
    const unit = byId.get(thread.concern.unitId)
    if (!unit) return null
    const concern = unitConcerns(unit, now).find((c) => c.key === thread.concern?.key)
    return concern ? concernGuide(concern, unit) : null
  }, [thread, byId, now])
}

const PlayButton = ({ onClick, label = 'Play it' }: { onClick: () => void; label?: string }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
  >
    {label}
    <ArrowRightIcon className="size-3.5" />
  </button>
)

const ThreadBody = ({
  thread,
  byId,
  now,
  onPlay,
  compact,
}: {
  thread: Thread
  byId: Map<number, FortUnit>
  now: GameTime | null
  onPlay: (thread: Thread) => void
  compact?: boolean
}) => {
  const Icon = KIND_ICON[thread.kind]
  const cast = thread.unitIds.map((id) => byId.get(id)).filter((u): u is FortUnit => Boolean(u))
  const guide = useThreadGuide(thread, byId, now)
  return (
    <>
      <span className="flex items-start gap-2">
        <Icon className={cn('mt-0.5 size-4 shrink-0', KIND_TINT[thread.tone])} />
        <span className={cn('min-w-0 font-medium text-pretty', compact && 'line-clamp-2')}>
          {thread.title}
        </span>
      </span>
      <span className={cn('text-sm text-muted-foreground text-pretty', compact && 'line-clamp-2')}>
        {thread.prompt}
      </span>
      <CastFaces units={cast} size={20} className="mt-auto pt-1" />
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <PlayButton onClick={() => onPlay(thread)} />
        {guide ? <GuideButton guide={guide} label="Help in the game" /> : null}
      </span>
    </>
  )
}

/** Today's dwarf, as the first cell of the band. */
const TodayCell = ({
  unit,
  now,
  onMeet,
  onNext,
}: {
  unit: FortUnit
  now: GameTime | null
  onMeet: (unit: FortUnit) => void
  onNext: () => void
}) => {
  const thought = notableThought(unit, now)
  const p = pronouns(unit)
  return (
    <li className="flex w-72 shrink-0 snap-start flex-col gap-2 bg-muted/30 p-4">
      <span className="flex items-center gap-3">
        <Portrait unit={unit} size={36} className="bg-background" />
        <span className="flex min-w-0 flex-col">
          <span className="text-xs text-muted-foreground">Meet today</span>
          <span className="truncate text-base font-medium">{firstName(unit)}</span>
          <span className="truncate text-xs text-muted-foreground">{unit.profession}</span>
        </span>
      </span>
      <span className="line-clamp-2 text-sm text-muted-foreground text-pretty">
        {thought
          ? `Lately ${p.they} ${thoughtPhrase(thought[0], thought[1], unit)}.`
          : `${firstName(unit)} has kept to ${p.self} lately.`}
      </span>
      <span className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
        <PlayButton onClick={() => onMeet(unit)} label={`Meet ${p.them}`} />
        <button
          type="button"
          onClick={onNext}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ShuffleIcon className="size-3.5" />
          Someone else
        </button>
      </span>
    </li>
  )
}

/** Scenes waiting to be played, across the page: today's dwarf, then the fortress's threads. */
export const ThreadBand = ({
  threads,
  loading,
  byId,
  now,
  today,
  onMeet,
  onNextToday,
  onPlay,
}: {
  threads: Thread[]
  loading: boolean
  byId: Map<number, FortUnit>
  now: GameTime | null
  today: FortUnit | null
  onMeet: (unit: FortUnit) => void
  onNextToday: () => void
  onPlay: (thread: Thread) => void
}) => (
  <section aria-labelledby="scenes-waiting" className="flex flex-col gap-3 border-b pt-4">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4">
      <h2
        id="scenes-waiting"
        className="flex items-center gap-2 text-base leading-none font-medium"
      >
        <FlameIcon className="size-4 text-primary" />
        Scenes waiting to be played
      </h2>
      <p className="text-sm text-muted-foreground">
        What is going on in the fortress now. Pick one and its cast steps on stage.
      </p>
    </div>
    <ul className="flex snap-x snap-mandatory divide-x overflow-x-auto border-t">
      {today ? <TodayCell unit={today} now={now} onMeet={onMeet} onNext={onNextToday} /> : null}
      {loading
        ? [0, 1, 2].map((i) => (
            <li key={i} className="flex w-72 shrink-0 flex-col gap-2 p-4">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-10 w-full" />
            </li>
          ))
        : threads.map((thread) => (
            <li key={thread.key} className="flex w-72 shrink-0 snap-start flex-col gap-2 p-4">
              <ThreadBody thread={thread} byId={byId} now={now} onPlay={onPlay} compact />
            </li>
          ))}
      {!loading && !threads.length ? (
        <li className="flex w-80 shrink-0 flex-col justify-center p-4 text-sm text-muted-foreground">
          The fortress is quiet. Choose your own cast on the stage below.
        </li>
      ) : null}
    </ul>
  </section>
)

/** The same threads as a list down the page. */
export const ThreadList = ({
  threads,
  loading,
  byId,
  now,
  onPlay,
  className,
}: {
  threads: Thread[]
  loading: boolean
  byId: Map<number, FortUnit>
  now: GameTime | null
  onPlay: (thread: Thread) => void
  className?: string
}) => {
  if (loading)
    return (
      <div className={cn('flex flex-col gap-3', className)}>
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    )
  if (!threads.length)
    return (
      <p className={cn('text-sm text-muted-foreground', className)}>
        The fortress is quiet. Choose your own cast.
      </p>
    )
  return (
    <ul className={cn('flex flex-col divide-y', className)}>
      {threads.map((thread) => (
        <li key={thread.key} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
          <ThreadBody thread={thread} byId={byId} now={now} onPlay={onPlay} />
        </li>
      ))}
    </ul>
  )
}
