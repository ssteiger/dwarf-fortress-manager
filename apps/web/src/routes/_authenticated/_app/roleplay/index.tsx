import type { FortUnit } from '@fortress/db-drizzle'
import { createFileRoute } from '@tanstack/react-router'
import * as React from 'react'

import { dwarfOfTheDay } from '~/lib/fortress/people/scenes'
import type { Thread } from '~/lib/fortress/people/scenes'
import { SectionBoundary } from '../fortress/-components/FortChrome'
import { LogPanel } from './-components/LogPanel'
import { RoleplayShell, scrollToStage } from './-components/Shell'
import { Stage } from './-components/Stage'
import { ThreadBand } from './-components/Threads'
import {
  castParam,
  parseCast,
  readRoleplaySearch,
  useCastControls,
  useRoleplayBase,
  useRoleplayBoard,
  useRoleplayLog,
} from './-components/data'

const ScenesWaitingPage = () => {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const base = useRoleplayBase()
  const board = useRoleplayBoard()
  const log = useRoleplayLog()
  const ids = React.useMemo(() => parseCast(search.cast), [search.cast])
  const write = React.useCallback(
    (next: number[]) => navigate({ search: { cast: castParam(next) }, replace: true }),
    [navigate],
  )
  const cast = useCastControls(ids, write)
  const [skip, setSkip] = React.useState(0)
  const today = dwarfOfTheDay(base.pool, base.now, skip)
  const actors = ids.map((id) => base.byId.get(id)).filter((u): u is FortUnit => Boolean(u))

  const play = (thread: Thread) => {
    cast.set(thread.unitIds)
    scrollToStage()
  }
  const meet = (unit: FortUnit) => {
    cast.set([unit.id])
    scrollToStage()
  }

  return (
    <RoleplayShell
      current="/roleplay"
      cast={search.cast}
      base={base}
      isFetching={base.unitsQuery.isFetching || board.isFetching}
      onRefresh={() => {
        base.unitsQuery.refetch()
        board.refetch()
        log.query.refetch()
      }}
    >
      <SectionBoundary name="Scenes waiting to be played" className="border-b p-4">
        <ThreadBand
          threads={board.data?.threads ?? []}
          loading={board.isLoading}
          byId={base.byId}
          now={base.now}
          today={today}
          onMeet={meet}
          onNextToday={() => setSkip((s) => s + 1)}
          onPlay={play}
        />
      </SectionBoundary>
      <div className="grid flex-1 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div id="stage" className="min-w-0 scroll-mt-4">
          <SectionBoundary name="The stage" className="p-4">
            <Stage
              cast={cast}
              byId={base.byId}
              citizens={base.citizens}
              now={base.now}
              log={log}
              emptyHint="Pick a scene waiting above and its cast steps on stage, meet today’s dwarf, or choose your own cast."
            />
          </SectionBoundary>
        </div>
        <SectionBoundary
          name="Your role play log"
          className="border-t p-4 xl:border-t-0 xl:border-l"
        >
          <LogPanel
            log={log}
            byId={base.byId}
            cast={actors}
            className="border-t xl:border-t-0 xl:border-l"
          />
        </SectionBoundary>
      </div>
    </RoleplayShell>
  )
}

export const Route = createFileRoute('/_authenticated/_app/roleplay/')({
  validateSearch: readRoleplaySearch,
  component: ScenesWaitingPage,
})
