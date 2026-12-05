import type { FortUnit } from '@fortress/db-drizzle'
import {
  Button,
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@fortress/ui'
import { CheckIcon, UserPlusIcon } from 'lucide-react'
import * as React from 'react'

import { firstName } from '~/lib/fortress/people/units'
import { Portrait } from './Parts'

/** Search the citizens and put one on stage, or take them off. */
export const CastPicker = ({
  citizens,
  cast,
  onToggle,
  label = 'Add someone',
}: {
  citizens: FortUnit[]
  cast: number[]
  onToggle: (id: number) => void
  label?: string
}) => {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1.5">
          <UserPlusIcon className="size-3.5" />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="start">
        <Command>
          <CommandInput placeholder="Find a citizen by name or trade…" />
          <CommandList>
            <CommandEmpty>No citizen by that name.</CommandEmpty>
            {citizens.map((unit) => {
              const on = cast.includes(unit.id)
              return (
                <CommandItem
                  key={unit.id}
                  value={`${unit.id} ${unit.nickname} ${unit.name} ${unit.readable} ${unit.profession}`}
                  onSelect={() => onToggle(unit.id)}
                  className="gap-2"
                >
                  <Portrait unit={unit} size={20} className="bg-background" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{firstName(unit)}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {unit.profession}
                    </span>
                  </span>
                  {on ? <CheckIcon className="size-4 text-primary" aria-label="On stage" /> : null}
                </CommandItem>
              )
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
