import type { FortUnit } from '@fortress/db-drizzle'
import { Button, Input, Skeleton, Textarea, cn } from '@fortress/ui'
import { formatDistanceToNow } from 'date-fns'
import {
  BookOpenTextIcon,
  CopyIcon,
  MessageSquareQuoteIcon,
  NotebookPenIcon,
  PencilIcon,
  Trash2Icon,
} from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'

import { formatGameTick } from '~/lib/fortress/format'
import type { LogEntry, LogKind } from '~/lib/fortress/server/roleplayLog'
import { UnitChip } from '../../fortress/-components/Insights'
import { listNames } from './Parts'
import type { RoleplayLog } from './data'

const KIND: Record<LogKind, { label: string; Icon: React.ComponentType<{ className?: string }> }> =
  {
    scene: { label: 'Scene', Icon: BookOpenTextIcon },
    voice: { label: 'In their words', Icon: MessageSquareQuoteIcon },
    note: { label: 'Note', Icon: NotebookPenIcon },
  }

const CLAMP_AT = 420

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('Copied')
  } catch {
    toast.error('The clipboard would not take it.')
  }
}

const Entry = ({
  entry,
  byId,
  log,
}: {
  entry: LogEntry
  byId: Map<number, FortUnit>
  log: RoleplayLog
}) => {
  const [editing, setEditing] = React.useState(false)
  const [title, setTitle] = React.useState(entry.title)
  const [body, setBody] = React.useState(entry.body)
  const [open, setOpen] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)
  const kind = KIND[entry.kind] ?? KIND.note
  const cast = entry.unitIds.map((id) => byId.get(id)).filter((u): u is FortUnit => Boolean(u))
  const long = entry.body.length > CLAMP_AT
  const when =
    entry.gameYear !== null && entry.gameTick !== null
      ? formatGameTick(entry.gameYear, entry.gameTick)
      : formatDistanceToNow(new Date(entry.createdAt), { addSuffix: true })

  if (editing)
    return (
      <li className="flex flex-col gap-2 py-3">
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="A title, if you like"
          aria-label="Title"
          maxLength={200}
        />
        <Textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          className="min-h-40"
          aria-label="Entry"
        />
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setEditing(false)
              setTitle(entry.title)
              setBody(entry.body)
            }}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={!body.trim() || log.update.isPending}
            onClick={() =>
              log.update.mutate(
                { id: entry.id, title, body },
                {
                  onSuccess: () => {
                    setEditing(false)
                    toast.success('Entry saved')
                  },
                },
              )
            }
          >
            Save
          </Button>
        </div>
      </li>
    )

  return (
    <li className="group flex flex-col gap-1.5 py-3 animate-in fade-in slide-in-from-top-1 duration-300">
      <div className="flex items-start gap-2">
        <kind.Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-pretty">{entry.title || kind.label}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{when}</p>
        </div>
        <div className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <Button
            size="icon"
            variant="ghost"
            className="size-7"
            aria-label="Copy"
            onClick={() => copy(entry.body)}
          >
            <CopyIcon className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-7"
            aria-label="Edit"
            onClick={() => setEditing(true)}
          >
            <PencilIcon className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-7"
            aria-label="Remove"
            onClick={() => setConfirming(true)}
          >
            <Trash2Icon className="size-3.5" />
          </Button>
        </div>
      </div>
      <p
        className={cn(
          'pl-6 text-sm whitespace-pre-line text-pretty',
          long && !open && 'line-clamp-6',
        )}
      >
        {entry.body}
      </p>
      {long ? (
        <button
          type="button"
          className="self-start pl-6 text-sm text-primary underline-offset-4 hover:underline"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Show less' : 'Read it all'}
        </button>
      ) : null}
      {cast.length ? (
        <div className="flex flex-wrap gap-1.5 pl-6">
          {cast.map((u) => (
            <UnitChip key={u.id} unit={u} />
          ))}
        </div>
      ) : null}
      {confirming ? (
        <div className="ml-6 flex flex-wrap items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm">
          <span className="flex-1">Remove this entry for good?</span>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
            Keep it
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={log.remove.isPending}
            onClick={() => log.remove.mutate(entry.id)}
          >
            Remove
          </Button>
        </div>
      ) : null}
    </li>
  )
}

/** The role play log for this fortress: a line to add, then every entry, newest first. */
export const LogPanel = ({
  log,
  byId,
  cast,
  className,
}: {
  log: RoleplayLog
  byId: Map<number, FortUnit>
  /** The dwarves on stage; a note written now is about them. */
  cast: FortUnit[]
  className?: string
}) => {
  const [draft, setDraft] = React.useState('')
  const entries = log.query.data ?? []
  const add = () =>
    log.add.mutate(
      { kind: 'note', body: draft, unitIds: cast.map((u) => u.id) },
      { onSuccess: () => setDraft('') },
    )
  return (
    <section
      aria-labelledby="roleplay-log"
      className={cn('flex min-w-0 flex-col gap-3 p-4', className)}
    >
      <div>
        <h2
          id="roleplay-log"
          className="flex items-center gap-2 text-base leading-none font-medium"
        >
          <NotebookPenIcon className="size-4 text-primary" />
          Your role play log
          {entries.length ? (
            <span className="text-sm font-normal text-muted-foreground tabular-nums">
              {entries.length}
            </span>
          ) : null}
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Scenes you keep and what happened in your telling, dated in game time. Only you see it.
        </p>
      </div>
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (draft.trim()) add()
        }}
      >
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && draft.trim()) {
              event.preventDefault()
              add()
            }
          }}
          placeholder={
            cast.length
              ? `What happened with ${listNames(cast)}?`
              : 'What happened in the fortress, in your telling?'
          }
          className="min-h-20"
          aria-label="New log entry"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{cast.length ? `About ${listNames(cast)}.` : null}</span>
          <Button type="submit" size="sm" disabled={!draft.trim() || log.add.isPending}>
            Add to the log
          </Button>
        </div>
      </form>
      {log.query.isLoading ? (
        <Skeleton className="h-20 w-full" />
      ) : entries.length ? (
        <ul className="flex flex-col divide-y border-t">
          {entries.map((entry) => (
            <Entry key={entry.id} entry={entry} byId={byId} log={log} />
          ))}
        </ul>
      ) : (
        <p className="border-t pt-3 text-sm text-muted-foreground">
          Nothing in the log yet. Scenes you keep and notes you add land here.
        </p>
      )}
    </section>
  )
}
