import { ArrowLeft, Trash2 } from 'lucide-react'
import type { Ref } from 'react'

import type { useUpdatePlannedEventMutation } from '@/entities/planned-event/api/useUpdatePlannedEventMutation'
import type { PlannedEvent } from '@/entities/planned-event/model/types'
import { PlannedExpenseIconAvatar } from '@/entities/planned-expense/ui/PlannedExpenseIconAvatar'
import { PlannedExpenseIconPicker } from '@/entities/planned-expense/ui/PlannedExpenseIconPicker'
import { Button, Popover, PopoverContent, PopoverTrigger } from '@/shared/ui'
import { SheetClose, SheetDescription, SheetTitle } from '@/shared/ui/sheet'

type EventHeaderProps = {
  event: PlannedEvent
  update: ReturnType<typeof useUpdatePlannedEventMutation>
  titleInput: Ref<HTMLInputElement>
  description: string
  onDelete: (event: PlannedEvent) => void
}

export function EventHeader({
  event,
  update,
  titleInput,
  description,
  onDelete,
}: EventHeaderProps) {
  const saveTitle = (input: HTMLInputElement) => {
    if (update.isPending) return
    const title = input.value.trim()
    input.value = title || event.title
    if (title && title !== event.title) {
      update.mutate(
        { id: event.id, payload: { title } },
        {
          onError: () => {
            input.value = event.title
          },
        },
      )
    }
  }

  return (
    <header className="shrink-0 border-b px-4 py-3 sm:px-6">
      <div className="flex items-center gap-2 sm:gap-3">
        <SheetClose asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="-ml-2 md:hidden"
            aria-label="Вернуться к сводке"
          >
            <ArrowLeft />
          </Button>
        </SheetClose>
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Изменить иконку и цвет события"
              title="Изменить иконку и цвет"
              className="shrink-0 cursor-pointer rounded-full hover:ring-2 hover:ring-zinc-300 focus-visible:ring-2"
            >
              <PlannedExpenseIconAvatar
                iconName={event.icon_name}
                iconColor={event.icon_color}
              />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            sideOffset={10}
            collisionPadding={12}
            aria-label="Иконка и цвет события"
            className="max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto p-3 md:w-[440px]"
          >
            <PlannedExpenseIconPicker
              iconName={event.icon_name}
              iconColor={event.icon_color}
              disabled={update.isPending}
              onIconChange={(icon_name) =>
                update.mutate({ id: event.id, payload: { icon_name } })
              }
              onColorChange={(icon_color) =>
                update.mutate({ id: event.id, payload: { icon_color } })
              }
            />
          </PopoverContent>
        </Popover>
        <div className="min-w-0 flex-1">
          <SheetTitle className="sr-only">{event.title}</SheetTitle>
          <input
            ref={titleInput}
            key={event.title}
            aria-label="Название события"
            defaultValue={event.title}
            readOnly={update.isPending}
            className="-mx-1 block w-full truncate rounded px-1 text-base font-semibold outline-none hover:bg-muted focus:bg-muted focus:ring-1 focus:ring-ring"
            onBlur={(e) => saveTitle(e.currentTarget)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
          />
          <SheetDescription className="text-xs">{description}</SheetDescription>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label="Удалить событие"
          title="Удалить событие"
          onClick={() => onDelete(event)}
        >
          <Trash2 />
        </Button>
      </div>
    </header>
  )
}
