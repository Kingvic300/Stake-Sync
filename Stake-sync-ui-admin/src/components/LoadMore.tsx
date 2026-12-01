import { Button } from './ui'

/** "Show more" under a paged list. Hidden on the last page; the button shows its own busy state. */
export function LoadMore({ list, className }: { list: { hasMore: boolean; loadMore: () => void; loadingMore: boolean; error: string; items: unknown[] | null }; className?: string }) {
  if (!list.items?.length) return null
  return (
    <div className={className ?? 'mt-4'}>
      {list.hasMore && (
        <div className="flex justify-center">
          <Button variant="secondary" busy={list.loadingMore} onClick={list.loadMore}>
            Show more
          </Button>
        </div>
      )}
      {list.error && <p className="mt-3 text-center text-sm text-miss">Couldn’t load more. Try again.</p>}
    </div>
  )
}
