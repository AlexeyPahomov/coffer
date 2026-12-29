import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { useUpdatePlannedEventMutation } from '@/entities/planned-event/api/useUpdatePlannedEventMutation'
import { Sheet } from '@/shared/ui/sheet'

import { EventHeader } from './EventHeader'

function Header() {
  return createElement(EventHeader, {
    update: useUpdatePlannedEventMutation(),
    event: {
      id: 'trip',
      title: 'Отпуск',
      icon_name: 'plane',
      icon_color: 'blue',
      include_in_forecast: true,
    },
    titleInput: null,
    description: 'Нет активных планов',
    onDelete: vi.fn(),
  })
}

it('в шапке доступны название, иконка и удаление события без меню', () => {
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(Sheet, null, createElement(Header)),
    ),
  )

  expect(html).toMatch(
    /<input[^>]*aria-label="Название события"[^>]*value="Отпуск"/,
  )
  expect(html).toContain('aria-label="Изменить иконку и цвет события"')
  expect(html).toContain('aria-label="Удалить событие"')
  expect(html).toContain('aria-label="Вернуться к сводке"')
  expect(html).not.toContain('aria-haspopup="menu"')
})
