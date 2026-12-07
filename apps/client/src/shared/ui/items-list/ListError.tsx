import { getErrorMessage } from '@/shared/lib/errors'

import { Button } from '../button/Button'
import { Card, CardContent } from '../card/Card'

type ListErrorProps = {
  error: unknown
  fallbackMessage?: string
  onRetry?: () => void
}

export function ListError({
  error,
  fallbackMessage = 'Не удалось загрузить данные',
  onRetry,
}: ListErrorProps) {
  return (
    <Card className="flex min-h-0 flex-1 flex-col border-destructive/40 bg-destructive/5 ring-destructive/20">
      <CardContent className="flex flex-1 flex-col items-center justify-center py-8 text-center">
        <p className="text-sm font-medium text-destructive">
          {getErrorMessage(error, fallbackMessage)}
        </p>
        {onRetry ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={onRetry}
          >
            Повторить
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}
