import type * as React from 'react'

import { PageHeader, StatusBand } from '../../fortress/-components/FortChrome'
import { GuideProvider } from '../../fortress/-components/Guide'
import { LayoutSwitch } from './Parts'
import type { useRoleplayBase } from './data'

/** Header, game status and guide drawer shared by the three layouts. */
export const RoleplayShell = ({
  current,
  cast,
  base,
  onRefresh,
  isFetching,
  children,
}: {
  current: React.ComponentProps<typeof LayoutSwitch>['current']
  cast?: string
  base: ReturnType<typeof useRoleplayBase>
  onRefresh: () => void
  isFetching: boolean
  children: React.ReactNode
}) => (
  <GuideProvider>
    <div className="flex flex-1 flex-col">
      <PageHeader
        className="border-b p-4"
        title="Role play"
        description="Play your dwarves as people. Put a few on stage, see what binds or divides them, and let a scene unfold. What they are comes from the game; what happens is your telling."
        updatedAt={base.unitsQuery.data?.capturedAt}
        isFetching={isFetching}
        onRefresh={onRefresh}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2.5">
        <span className="text-sm text-muted-foreground">Layout</span>
        <LayoutSwitch current={current} cast={cast} />
      </div>
      <StatusBand state={base.state} />
      {children}
    </div>
  </GuideProvider>
)

/** Brings the stage into view after a thread or a dwarf was put on it. */
export function scrollToStage() {
  const reduce =
    document.documentElement.dataset.motion === 'reduce' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  requestAnimationFrame(() =>
    document
      .getElementById('stage')
      ?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }),
  )
}
