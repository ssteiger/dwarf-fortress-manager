import type { FortUnit } from '@fortress/db-drizzle'
import { createFileRoute } from '@tanstack/react-router'
import { FlameIcon } from 'lucide-react'
import * as React from 'react'

import { useFortPeople } from '~/lib/fortress/client/queries'
import type { Thread } from '~/lib/fortress/people/scenes'
import { SectionBoundary } from '../fortress/-components/FortChrome'
import { LogPanel } from './-components/LogPanel'
import { RoleplayShell, scrollToStage } from './-components/Shell'
import { Stage } from './-components/Stage'
import { ThreadList } from './-components/Threads'
import { TieWeb } from './-components/TieWeb'
import {
  castParam,
  parseCast,
  readRoleplaySearch,
  useCastControls,
  useRoleplayBase,
  useRoleplayBoard,
  useRoleplayLog,
} from './-components/data'

const THREADS_SHOWN = 6

const WebOfTiesPage = () => {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const base = useRoleplayBase()
  const board = useRoleplayBoard()
  const people = useFortPeople()
  const log = useRoleplayLog()
  const ids = React.useMemo(() => parseCast(search.cast), [search.cast])
  const write = React.useCallback(
    (next: number[]) => navigate({ search: { cast: castParam(next) }, replace: true }),
    [navigate],
  )
  const cast = useCastControls(ids, write)
  const actors = ids.map((id) => base.byId.get(id)).filter((u): u is FortUnit => Boolean(u))
  const threads = board.data?.threads ?? []
  const inThreads = React.useMemo(() => new Set(threads.flatMap((t) => t.unitIds)), [threads])

  const play = (thread: Thread) => {
    cast.set(thread.unitIds)
    scrollToStage()
  }

  return (
    <RoleplayShell
      current="/roleplay/web"
      cast={search.cast}
      base={base}
      isFetching={base.unitsQuery.isFetching || board.isFetching || people.isFetching}
      onRefresh={() => {
        base.unitsQuery.refetch()
        board.refetch()
        people.refetch()
        log.query.refetch()
      }}
    >
      <div className="grid flex-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col divide-y">
          <SectionBoundary name="The web of ties" className="p-4">
            <TieWeb
              citizens={base.citizens}
              bonds={people.data?.bonds ?? []}
              loading={base.unitsQuery.isLoading || people.isLoading}
              cast={cast.ids}
              highlight={inThreads}
              onToggle={cast.toggle}
            />
          </SectionBoundary>
          <section aria-labelledby="threads-now" className="flex flex-col gap-3 p-4">
            <h2
              id="threads-now"
              className="flex items-center gap-2 text-base leading-none font-medium"
            >
              <FlameIcon className="size-4 text-primary" />
              Scenes waiting to be played
            </h2>
            <SectionBoundary name="Scenes waiting to be played">
              <ThreadList
                threads={threads.slice(0, THREADS_SHOWN)}
                loading={board.isLoading}
                byId={base.byId}
                now={base.now}
                onPlay={play}
              />
            </SectionBoundary>
          </section>
        </div>
        <div className="flex min-w-0 flex-col divide-y border-t xl:border-t-0 xl:border-l">
          <div id="stage" className="scroll-mt-4">
            <SectionBoundary name="The stage" className="p-4">
              <Stage
                cast={cast}
                byId={base.byId}
                citizens={base.citizens}
                now={base.now}
                log={log}
                emptyHint="Click dwarves in the web to put them on stage. The ties between them show here."
              />
            </SectionBoundary>
          </div>
          <SectionBoundary name="Your role play log" className="p-4">
            <LogPanel log={log} byId={base.byId} cast={actors} />
          </SectionBoundary>
        </div>
      </div>
    </RoleplayShell>
  )
}

export const Route = createFileRoute('/_authenticated/_app/roleplay/web')({
  validateSearch: readRoleplaySearch,
  component: WebOfTiesPage,
})
