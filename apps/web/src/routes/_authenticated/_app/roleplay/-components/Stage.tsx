import type { FortUnit } from '@fortress/db-drizzle'
import { Button, Skeleton, Textarea, cn } from '@fortress/ui'
import { useMutation } from '@tanstack/react-query'
import {
  Loader2Icon,
  NotebookPenIcon,
  PenLineIcon,
  RotateCcwIcon,
  SendIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'

import type { Thread } from '~/lib/fortress/people/scenes'
import { firstName } from '~/lib/fortress/people/units'
import { type SceneTurn, playScene } from '~/lib/fortress/server/roleplay'
import type { GameTime } from '~/lib/fortress/time'
import { MoodBadge } from '../../fortress/-components/FortChrome'
import { CastPicker } from './CastPicker'
import { MeetDwarf } from './MeetDwarf'
import { FictionNote, Part, Portrait, ToneDot, listNames } from './Parts'
import { type CastControls, type RoleplayLog, useCastReading, useVoiceStatus } from './data'

const TIES_SHOWN = 6
const SUGGESTIONS_SHOWN = 4

/** One beat of a scene: narration as prose, "Name: line" as a spoken line. */
const SceneText = ({ text, names }: { text: string; names: string[] }) => {
  const speaker = new RegExp(
    `^(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}):\\s*(.+)$`,
  )
  return (
    <div className="flex flex-col gap-2 text-base leading-relaxed text-pretty">
      {text
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, i) => {
          const spoken = names.length ? line.match(speaker) : null
          return spoken ? (
            // Lines of one beat never reorder.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above
            <p key={i}>
              <span className="font-medium">{spoken[1]}:</span> {spoken[2]}
            </p>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: see above
            <p key={i} className="text-muted-foreground">
              {line}
            </p>
          )
        })}
    </div>
  )
}

/**
 * The stage: who is in the scene, what binds or divides them, where it
 * happens and how it could open, then the scene itself, played by the model
 * or told by the player, and kept in the log.
 */
export const Stage = ({
  cast,
  byId,
  citizens,
  now,
  log,
  emptyHint,
  suggestions = [],
  className,
}: {
  cast: CastControls
  byId: Map<number, FortUnit>
  citizens: FortUnit[]
  now: GameTime | null
  log: RoleplayLog
  emptyHint: React.ReactNode
  /** Threads offered as one-click casts while the stage is empty. */
  suggestions?: Thread[]
  className?: string
}) => {
  const actors = cast.ids.map((id) => byId.get(id)).filter((u): u is FortUnit => Boolean(u))
  const castKey = actors.map((u) => u.id).join('-')
  const reading = useCastReading(actors.map((u) => u.id))
  const voice = useVoiceStatus()
  const [settingKey, setSettingKey] = React.useState<string | null>(null)
  const [openerKey, setOpenerKey] = React.useState<string | null>(null)
  const [turns, setTurns] = React.useState<SceneTurn[]>([])
  const [direction, setDirection] = React.useState('')
  const [telling, setTelling] = React.useState('')
  const [writing, setWriting] = React.useState(false)
  const [allTies, setAllTies] = React.useState(false)
  const [seenCast, setSeenCast] = React.useState(castKey)
  if (seenCast !== castKey) {
    setSeenCast(castKey)
    setTurns([])
    setOpenerKey(null)
    setDirection('')
  }

  const data = reading.data?.unitIds.join('-') === castKey ? reading.data : null
  const settings = data?.settings ?? []
  const setting = settings.find((s) => s.key === settingKey) ?? settings[0] ?? null
  const opener = data?.openers.find((o) => o.key === openerKey) ?? null
  const ties = data?.ties ?? []
  const names = actors.map(firstName)

  const play = useMutation({
    mutationFn: (input: { direction?: string; fresh?: boolean }) =>
      playScene({
        data: {
          unitIds: actors.map((u) => u.id),
          setting: setting?.label,
          opener: opener?.text,
          direction: input.direction,
          history: turns,
          fresh: input.fresh,
        },
      }),
    onSuccess: (voiced, input) => {
      setTurns((t) => [
        ...t,
        ...(input.direction ? [{ role: 'player' as const, text: input.direction }] : []),
        { role: 'scene' as const, text: voiced.text },
      ])
      setDirection('')
    },
    onError: (error) => toast.error(error.message),
  })

  const keepScene = () => {
    const body = turns
      .map((t) => (t.role === 'player' ? `(You asked for: ${t.text})` : t.text))
      .join('\n\n')
    log.add.mutate({
      kind: 'scene',
      title: `${listNames(actors)}${setting ? `, ${setting.label.charAt(0).toLowerCase()}${setting.label.slice(1)}` : ''}`,
      body,
      unitIds: actors.map((u) => u.id),
    })
  }
  const keepTelling = () =>
    log.add.mutate(
      {
        kind: 'scene',
        title: `${listNames(actors)}${setting ? `, ${setting.label.charAt(0).toLowerCase()}${setting.label.slice(1)}` : ''}`,
        body: [opener ? `(${opener.text})` : '', telling].filter(Boolean).join('\n\n'),
        unitIds: actors.map((u) => u.id),
      },
      { onSuccess: () => setTelling('') },
    )

  const modelOn = Boolean(voice.data?.enabled)
  const shownTies = allTies ? ties : ties.slice(0, TIES_SHOWN)

  return (
    <section aria-label="The stage" className={cn('flex min-w-0 flex-col gap-5 p-4', className)}>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-4">
        {actors.map((unit) => (
          <div
            key={unit.id}
            className="group relative flex w-24 flex-col items-center gap-1.5 text-center animate-in fade-in zoom-in-90 slide-in-from-bottom-2 duration-300"
          >
            <Portrait unit={unit} size={actors.length > 3 ? 40 : 56} />
            <span className="w-full truncate text-sm font-medium" title={unit.readable}>
              {firstName(unit)}
            </span>
            <span className="-mt-1 w-full truncate text-xs text-muted-foreground">
              {unit.profession}
            </span>
            <MoodBadge category={unit.stress_category} className="text-[11px]" />
            <button
              type="button"
              onClick={() => cast.remove(unit.id)}
              aria-label={`Take ${firstName(unit)} off the stage`}
              title={`Take ${firstName(unit)} off the stage`}
              className="absolute -top-1.5 right-2 grid size-6 place-items-center rounded-full border bg-background text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
        ))}
        <div className={cn('flex flex-col gap-2', actors.length ? 'pb-8' : '')}>
          {actors.length ? null : (
            <div className="max-w-md">
              <h2 className="text-lg font-medium">Nobody is on stage yet</h2>
              <p className="mt-1 text-sm text-muted-foreground">{emptyHint}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <CastPicker
              citizens={citizens}
              cast={cast.ids}
              onToggle={cast.toggle}
              label={actors.length ? 'Add someone' : 'Choose who is in it'}
            />
            {actors.length ? (
              <Button size="sm" variant="ghost" onClick={() => cast.set([])}>
                Clear the stage
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {!actors.length && suggestions.length ? (
        <Part title="Or start with one of these" className="max-w-xl">
          <ul className="flex flex-col gap-1">
            {[...suggestions]
              .sort((a, b) => b.unitIds.length - a.unitIds.length)
              .slice(0, SUGGESTIONS_SHOWN)
              .map((thread) => (
                <li key={thread.key}>
                  <button
                    type="button"
                    onClick={() => cast.set(thread.unitIds)}
                    className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-accent"
                  >
                    <span className="flex shrink-0">
                      {thread.unitIds.map((id, i) => {
                        const unit = byId.get(id)
                        return unit ? (
                          <Portrait
                            key={id}
                            unit={unit}
                            size={24}
                            className={cn('bg-background', i > 0 && '-ml-2')}
                          />
                        ) : null
                      })}
                    </span>
                    <span className="min-w-0 flex-1 text-sm text-pretty">{thread.title}</span>
                  </button>
                </li>
              ))}
          </ul>
        </Part>
      ) : null}

      {actors.length === 1 ? (
        <MeetDwarf unitId={actors[0].id} now={now} bare className="border-t pt-4" />
      ) : null}

      {actors.length > 1 ? (
        <Part
          title="Between them"
          className="border-t pt-4"
          action={
            ties.length > TIES_SHOWN ? (
              <button
                type="button"
                className="text-sm text-primary underline-offset-4 hover:underline"
                onClick={() => setAllTies((v) => !v)}
              >
                {allTies ? 'Fewer' : `All ${ties.length}`}
              </button>
            ) : null
          }
        >
          {!data ? (
            <Skeleton className="h-12 w-full" />
          ) : ties.length ? (
            <ul className="flex flex-col gap-1.5 text-base">
              {shownTies.map((tie) => (
                <li
                  key={tie.key}
                  className="flex gap-2.5 animate-in fade-in slide-in-from-left-1 duration-300"
                >
                  <ToneDot tone={tie.tone} className="mt-2.5" />
                  <span className="min-w-0 flex-1 text-pretty">{tie.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              The game records nothing between them yet. Strangers make good scenes too.
            </p>
          )}
        </Part>
      ) : null}

      {actors.length && data ? (
        <div className="grid gap-x-8 gap-y-5 border-t pt-4 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
          <Part title="Where">
            <div className="flex flex-wrap gap-1.5">
              {settings.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  title={s.why}
                  aria-pressed={setting?.key === s.key}
                  onClick={() => setSettingKey(s.key)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-sm transition-colors hover:bg-accent',
                    setting?.key === s.key &&
                      'border-primary bg-primary text-primary-foreground hover:bg-primary/90',
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
            {setting?.why ? <p className="text-xs text-muted-foreground">{setting.why}</p> : null}
          </Part>
          <Part title={actors.length === 1 ? 'Ways into a scene' : 'How it could open'}>
            {data.openers.length ? (
              <ul className="flex flex-col gap-1">
                {data.openers.map((o) => (
                  <li key={o.key}>
                    <button
                      type="button"
                      aria-pressed={opener?.key === o.key}
                      onClick={() => setOpenerKey(opener?.key === o.key ? null : o.key)}
                      className={cn(
                        '-mx-2 w-[calc(100%+1rem)] rounded-md border border-transparent px-2 py-1.5 text-left text-sm text-pretty transition-colors hover:bg-accent',
                        opener?.key === o.key && 'border-border bg-accent font-medium',
                      )}
                    >
                      {o.text}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                Their life is quiet for now. Pick a place and see where it goes.
              </p>
            )}
          </Part>
        </div>
      ) : null}

      {actors.length && data ? (
        <div className="flex flex-col gap-3 border-t pt-4">
          {turns.length ? (
            <div className="flex flex-col gap-3 rounded-md bg-muted/40 p-4">
              {turns.map((turn, i) =>
                turn.role === 'player' ? (
                  // Turns only ever get appended.
                  // biome-ignore lint/suspicious/noArrayIndexKey: see above
                  <p key={i} className="text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">You:</span> {turn.text}
                  </p>
                ) : (
                  // biome-ignore lint/suspicious/noArrayIndexKey: see above
                  <div key={i} className="animate-in fade-in duration-500">
                    <SceneText text={turn.text} names={names} />
                  </div>
                ),
              )}
              <FictionNote model={voice.data?.model} />
            </div>
          ) : null}

          {modelOn ? (
            turns.length ? (
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  play.mutate({ direction: direction.trim() || undefined })
                }}
              >
                <div className="flex gap-2">
                  <input
                    value={direction}
                    onChange={(event) => setDirection(event.target.value)}
                    placeholder="What happens next? Leave empty to let it run."
                    maxLength={600}
                    disabled={play.isPending}
                    aria-label="What happens next"
                    className="h-9 min-w-0 flex-1 rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
                  />
                  <Button type="submit" size="sm" className="h-9 gap-1.5" disabled={play.isPending}>
                    {play.isPending ? (
                      <Loader2Icon className="size-3.5 animate-spin" />
                    ) : (
                      <SendIcon className="size-3.5" />
                    )}
                    Go on
                  </Button>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setTurns([])}
                  >
                    <RotateCcwIcon className="size-3.5" />
                    Start over
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={keepScene}
                    disabled={log.add.isPending}
                  >
                    <NotebookPenIcon className="size-3.5" />
                    Keep it in the log
                  </Button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  className="gap-1.5"
                  onClick={() => play.mutate({})}
                  disabled={play.isPending}
                >
                  {play.isPending ? (
                    <Loader2Icon className="size-4 animate-spin" />
                  ) : (
                    <SparklesIcon className="size-4" />
                  )}
                  {play.isPending ? 'The scene is being written…' : 'Play the scene'}
                </Button>
                <span className="text-sm text-muted-foreground">
                  {voice.data?.model} writes it from their sheets
                  {opener ? ' and the opening you picked' : ''}. Then you steer.
                </span>
                {!writing ? (
                  <button
                    type="button"
                    className="ml-auto inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
                    onClick={() => setWriting(true)}
                  >
                    <PenLineIcon className="size-3.5" />
                    Tell it yourself
                  </button>
                ) : null}
              </div>
            )
          ) : null}

          {!modelOn || writing ? (
            <form
              className="flex flex-col gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                if (telling.trim()) keepTelling()
              }}
            >
              <Textarea
                value={telling}
                onChange={(event) => setTelling(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && telling.trim()) {
                    event.preventDefault()
                    keepTelling()
                  }
                }}
                placeholder={
                  opener
                    ? `${opener.text}\n\nTell what happens…`
                    : `How does it go between ${listNames(actors)}?`
                }
                className="min-h-28"
                aria-label="Your telling of the scene"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>
                  {modelOn ? null : (
                    <>
                      Set{' '}
                      <code className="rounded bg-muted px-1 text-xs">
                        LEGENDS_NARRATOR_PROVIDER
                      </code>{' '}
                      and{' '}
                      <code className="rounded bg-muted px-1 text-xs">
                        LEGENDS_NARRATOR_API_KEY
                      </code>{' '}
                      to have a language model play scenes from their sheets.
                    </>
                  )}
                </span>
                <Button
                  type="submit"
                  size="sm"
                  className="gap-1.5"
                  disabled={!telling.trim() || log.add.isPending}
                >
                  <NotebookPenIcon className="size-3.5" />
                  Keep it in the log
                </Button>
              </div>
            </form>
          ) : null}
        </div>
      ) : actors.length ? (
        <Skeleton className="h-24 w-full" />
      ) : null}
    </section>
  )
}
