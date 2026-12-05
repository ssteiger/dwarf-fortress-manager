import type { FortUnit } from '@fortress/db-drizzle'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@fortress/ui'
import { createFileRoute } from '@tanstack/react-router'
import * as React from 'react'

import { dwarfOfTheDay } from '~/lib/fortress/people/scenes'
import type { Thread } from '~/lib/fortress/people/scenes'
import { SectionBoundary } from '../fortress/-components/FortChrome'
import { LogPanel } from './-components/LogPanel'
import { MeetDwarf } from './-components/MeetDwarf'
import { Roster } from './-components/Roster'
import { RoleplayShell } from './-components/Shell'
import { Stage } from './-components/Stage'
import { ThreadList } from './-components/Threads'
import {
  castParam,
  parseCast,
  readRoleplaySearch,
  useCastControls,
  useRoleplayBase,
  useRoleplayBoard,
  useRoleplayLog,
} from './-components/data'

type Tab = 'scene' | 'meet' | 'now' | 'log'

const Count = ({ n }: { n: number }) =>
  n ? <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{n}</span> : null

const FourTabsPage = () => {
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
  const [tab, setTab] = React.useState<Tab>('scene')
  const [skip, setSkip] = React.useState(0)
  const today = dwarfOfTheDay(base.pool, base.now, skip)
  const actors = ids.map((id) => base.byId.get(id)).filter((u): u is FortUnit => Boolean(u))
  const threads = board.data?.threads ?? []

  const play = (thread: Thread) => {
    cast.set(thread.unitIds)
    setTab('scene')
  }

  return (
    <RoleplayShell
      current="/roleplay/tabs"
      cast={search.cast}
      base={base}
      isFetching={base.unitsQuery.isFetching || board.isFetching}
      onRefresh={() => {
        base.unitsQuery.refetch()
        board.refetch()
        log.query.refetch()
      }}
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="flex-1 gap-0">
        <div className="border-b px-4 py-3">
          <TabsList>
            <TabsTrigger value="scene">
              Scene
              <Count n={actors.length} />
            </TabsTrigger>
            <TabsTrigger value="meet">Meet</TabsTrigger>
            <TabsTrigger value="now">
              Now
              <Count n={threads.length} />
            </TabsTrigger>
            <TabsTrigger value="log">
              Log
              <Count n={log.query.data?.length ?? 0} />
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="scene" className="grid md:grid-cols-[17rem_minmax(0,1fr)]">
          <Roster
            citizens={base.citizens}
            cast={cast.ids}
            onToggle={cast.toggle}
            className="border-b md:border-r md:border-b-0"
          />
          <SectionBoundary name="The stage" className="p-4">
            <Stage
              cast={cast}
              byId={base.byId}
              citizens={base.citizens}
              now={base.now}
              log={log}
              emptyHint="Click citizens in the list to put them on stage, or take a scene from the Now tab."
              suggestions={threads}
            />
          </SectionBoundary>
        </TabsContent>

        <TabsContent value="meet" className="p-4">
          {today ? (
            <SectionBoundary name="Today’s dwarf">
              <MeetDwarf
                unitId={today.id}
                now={base.now}
                onNext={() => setSkip((s) => s + 1)}
                onCast={(unit) => {
                  cast.set([unit.id])
                  setTab('scene')
                }}
                className="max-w-4xl"
              />
            </SectionBoundary>
          ) : (
            <p className="text-sm text-muted-foreground">No citizens to meet yet.</p>
          )}
        </TabsContent>

        <TabsContent value="now" className="p-4">
          <div className="flex max-w-3xl flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              What is going on in the fortress now, each with its cast. Play one, or open the guide
              when someone needs help in the game.
            </p>
            <SectionBoundary name="What is going on now">
              <ThreadList
                threads={threads}
                loading={board.isLoading}
                byId={base.byId}
                now={base.now}
                onPlay={play}
              />
            </SectionBoundary>
          </div>
        </TabsContent>

        <TabsContent value="log">
          <SectionBoundary name="Your role play log" className="p-4">
            <LogPanel log={log} byId={base.byId} cast={actors} className="max-w-3xl" />
          </SectionBoundary>
        </TabsContent>
      </Tabs>
    </RoleplayShell>
  )
}

export const Route = createFileRoute('/_authenticated/_app/roleplay/tabs')({
  validateSearch: readRoleplaySearch,
  component: FourTabsPage,
})
