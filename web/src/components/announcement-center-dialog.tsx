/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { CheckCheck, Megaphone, Pin } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { RichContent } from '@/components/rich-content'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Separator } from '@/components/ui/separator'
import { getAnnouncementKey } from '@/hooks/use-notifications'
import {
  buildAnnouncementEntries,
  groupEntriesByMonth,
  type AnnouncementCategory,
  type AnnouncementCategoryKey,
  type AnnouncementEntry,
  type AnnouncementItem,
} from '@/lib/announcement-center'
import { cn } from '@/lib/utils'

const CATEGORY_LABEL_KEYS: Record<AnnouncementCategoryKey, string> = {
  system: 'System Announcements',
  pricing: 'Pricing Updates',
  model: 'Model Updates',
}

const CATEGORY_BADGE_CLASSES: Record<AnnouncementCategoryKey, string> = {
  system: 'bg-muted text-foreground',
  pricing: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  model: 'bg-info/12 text-info',
}

type AnnouncementCenterDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'bell' | 'home-popup'
  notice: string
  announcements: AnnouncementItem[]
  loading?: boolean
  isNoticeUnread?: boolean
  isAnnouncementRead?: (key: string) => boolean
  onMarkSingleNoticeRead?: () => void
  onMarkSingleAnnouncementRead?: (key: string) => void
  onMarkAllRead?: () => void
  onDismissForever?: () => void
}

export function AnnouncementCenterDialog({
  open,
  onOpenChange,
  mode,
  notice,
  announcements,
  loading = false,
  isNoticeUnread = false,
  isAnnouncementRead = () => true,
  onMarkSingleNoticeRead,
  onMarkSingleAnnouncementRead,
  onMarkAllRead,
  onDismissForever,
}: AnnouncementCenterDialogProps) {
  const { t, i18n } = useTranslation()
  const [category, setCategory] = useState<AnnouncementCategory>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const { pinnedNotice, items } = useMemo(
    () =>
      buildAnnouncementEntries({
        notice,
        announcements,
        isNoticeUnread,
        isAnnouncementRead,
        getKey: getAnnouncementKey,
        locale: i18n.language || 'zh',
        fallbackNoticeTitle: t('Site Notice'),
        fallbackAnnouncementTitle: t('System Announcements'),
      }),
    [
      notice,
      announcements,
      isNoticeUnread,
      isAnnouncementRead,
      i18n.language,
      t,
    ]
  )

  const categoryCounts = useMemo(() => {
    const counts = {
      all: items.length,
      system: 0,
      pricing: 0,
      model: 0,
    }
    for (const item of items) {
      counts[item.category] += 1
    }
    return counts
  }, [items])

  const filteredItems = useMemo(
    () =>
      category === 'all'
        ? items
        : items.filter((item) => item.category === category),
    [items, category]
  )

  const monthGroups = useMemo(
    () => groupEntriesByMonth(filteredItems),
    [filteredItems]
  )

  const showPinnedNotice = Boolean(pinnedNotice && category === 'all')

  const selectableEntries = useMemo(() => {
    const list: AnnouncementEntry[] = []
    if (showPinnedNotice && pinnedNotice) list.push(pinnedNotice)
    list.push(...filteredItems)
    return list
  }, [showPinnedNotice, pinnedNotice, filteredItems])

  const selectedEntry = useMemo(() => {
    if (selectableEntries.length === 0) return null
    const explicit = selectableEntries.find((entry) => entry.id === selectedId)
    if (explicit) return explicit
    const firstUnread = selectableEntries.find((entry) => entry.unread)
    if (firstUnread) return firstUnread
    return selectableEntries[0]
  }, [selectableEntries, selectedId])

  const unreadCount = useMemo(() => {
    let count = pinnedNotice?.unread ? 1 : 0
    for (const item of items) {
      if (item.unread) count += 1
    }
    return count
  }, [pinnedNotice, items])

  const totalCount = items.length + (pinnedNotice ? 1 : 0)

  const handleSelectEntry = (entry: AnnouncementEntry) => {
    setSelectedId(entry.id)
    if (!entry.unread) return
    if (entry.kind === 'notice') {
      onMarkSingleNoticeRead?.()
    } else {
      onMarkSingleAnnouncementRead?.(entry.id)
    }
  }

  const tabs: Array<{
    id: AnnouncementCategory
    label: string
    count: number
  }> = [
    { id: 'all', label: t('All'), count: categoryCounts.all },
    {
      id: 'system',
      label: t('System Announcements'),
      count: categoryCounts.system,
    },
    {
      id: 'pricing',
      label: t('Pricing Updates'),
      count: categoryCounts.pricing,
    },
    { id: 'model', label: t('Model Updates'), count: categoryCounts.model },
  ]

  let bodyContent = (
    <div className='grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[19rem_minmax(0,1fr)]'>
      <aside className='hover-scrollbar max-h-52 space-y-3 overflow-y-auto border-b p-3 md:max-h-none md:border-r md:border-b-0'>
        {showPinnedNotice && pinnedNotice && (
          <button
            type='button'
            onClick={() => handleSelectEntry(pinnedNotice)}
            className={cn(
              'w-full rounded-lg border p-3 text-left transition-colors',
              selectedEntry?.id === pinnedNotice.id
                ? 'border-primary/40 bg-primary/8'
                : 'border-border/80 bg-muted/30 hover:bg-muted/60'
            )}
          >
            <div className='flex items-center justify-between gap-2'>
              <span className='text-primary inline-flex items-center gap-1 text-[11px] font-semibold'>
                <Pin className='size-3' />
                {t('Site Notice')}
              </span>
              {pinnedNotice.unread && (
                <span
                  aria-hidden
                  className='bg-primary size-2 shrink-0 rounded-full'
                />
              )}
            </div>
            <p className='text-foreground mt-1.5 truncate text-sm font-medium'>
              {pinnedNotice.title}
            </p>
            {pinnedNotice.summary && (
              <p className='text-muted-foreground mt-0.5 truncate text-xs'>
                {pinnedNotice.summary}
              </p>
            )}
          </button>
        )}

        {monthGroups.map((group) => (
          <div key={group.monthKey} className='space-y-1.5'>
            {group.monthLabel && (
              <div className='text-muted-foreground px-1.5 text-[11px] font-semibold tracking-wide'>
                {group.monthLabel}
              </div>
            )}
            {group.items.map((item) => {
              const active = selectedEntry?.id === item.id
              return (
                <button
                  key={item.id}
                  type='button'
                  onClick={() => handleSelectEntry(item)}
                  className={cn(
                    'w-full rounded-lg border px-3 py-2.5 text-left transition-colors',
                    active
                      ? 'border-primary/40 bg-primary/8'
                      : 'border-transparent hover:border-border/70 hover:bg-muted/50'
                  )}
                >
                  <div className='flex items-center justify-between gap-2'>
                    <span
                      className={cn(
                        'inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium',
                        CATEGORY_BADGE_CLASSES[item.category]
                      )}
                    >
                      {t(CATEGORY_LABEL_KEYS[item.category])}
                    </span>
                    <div className='flex items-center gap-1.5'>
                      {item.dateLabel && (
                        <span className='text-muted-foreground font-mono text-[11px] tabular-nums'>
                          {item.dateLabel}
                        </span>
                      )}
                      {item.unread && (
                        <span
                          aria-hidden
                          className='bg-primary size-2 shrink-0 rounded-full'
                        />
                      )}
                    </div>
                  </div>
                  <p className='text-foreground mt-1.5 truncate text-sm font-medium'>
                    {item.title}
                  </p>
                  {item.summary && (
                    <p className='text-muted-foreground mt-0.5 truncate text-xs'>
                      {item.summary}
                    </p>
                  )}
                </button>
              )
            })}
          </div>
        ))}

        {!showPinnedNotice && filteredItems.length === 0 && (
          <Empty className='min-h-40 border-0 p-4'>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <Megaphone />
              </EmptyMedia>
              <EmptyTitle className='text-sm'>
                {t('No system announcements')}
              </EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
      </aside>

      <article className='hover-scrollbar min-h-0 overflow-y-auto px-5 py-4 sm:px-6'>
        {selectedEntry ? (
          <div className='space-y-4'>
            <div className='flex flex-wrap items-center gap-2'>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium',
                  selectedEntry.kind === 'notice'
                    ? 'bg-primary/10 text-primary'
                    : CATEGORY_BADGE_CLASSES[selectedEntry.category]
                )}
              >
                {selectedEntry.kind === 'notice' ? (
                  <>
                    <Pin className='size-3' />
                    {t('Site Notice')}
                  </>
                ) : (
                  t(CATEGORY_LABEL_KEYS[selectedEntry.category])
                )}
              </span>
              {selectedEntry.publishDate && (
                <span className='text-muted-foreground font-mono text-xs tabular-nums'>
                  {selectedEntry.publishDate}
                </span>
              )}
            </div>

            <RichContent breaks content={selectedEntry.content} />

            {selectedEntry.extra && (
              <>
                <Separator />
                <div className='text-muted-foreground text-xs'>
                  <RichContent breaks content={selectedEntry.extra} />
                </div>
              </>
            )}
          </div>
        ) : (
          <Empty className='min-h-48 border-0 p-6'>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <Megaphone />
              </EmptyMedia>
              <EmptyTitle>{t('No announcements at this time')}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
      </article>
    </div>
  )

  if (loading) {
    bodyContent = (
      <div className='flex min-h-0 flex-1 items-center justify-center p-6'>
        <Empty className='border-0 p-4'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <Megaphone />
            </EmptyMedia>
            <EmptyTitle>{t('Loading...')}</EmptyTitle>
            <EmptyDescription>
              {t('Latest platform updates and notices')}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    )
  } else if (!pinnedNotice && items.length === 0) {
    bodyContent = (
      <div className='flex min-h-0 flex-1 items-center justify-center p-6'>
        <Empty className='border-0 p-4'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <Megaphone />
            </EmptyMedia>
            <EmptyTitle>{t('No announcements at this time')}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='flex h-[min(82vh,40rem)] w-[min(56rem,calc(100vw-2rem))] max-w-[min(56rem,calc(100vw-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-[56rem]'>
        <DialogHeader className='gap-2.5 border-b px-5 py-3.5 pr-12'>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='bg-primary/10 text-primary flex size-7 shrink-0 items-center justify-center rounded-lg'>
              <Megaphone className='size-4' />
            </span>
            <DialogTitle>{t('System Announcements')}</DialogTitle>
            {unreadCount > 0 && (
              <Badge variant='secondary' className='h-5 text-[11px] tabular-nums'>
                {t('{{count}} unread', { count: unreadCount })}
              </Badge>
            )}
          </div>
          <DialogDescription>
            {t('Latest platform updates and notices')}
          </DialogDescription>

          {items.length > 0 && (
            <div className='flex flex-wrap items-center gap-1.5 pt-0.5'>
              {tabs.map((tab) => {
                const active = category === tab.id
                return (
                  <button
                    key={tab.id}
                    type='button'
                    onClick={() => {
                      setCategory(tab.id)
                      setSelectedId(null)
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <span>{tab.label}</span>
                    <span className='font-mono text-[11px] opacity-75 tabular-nums'>
                      {tab.count}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </DialogHeader>

        {bodyContent}

        <DialogFooter className='m-0 flex-row items-center justify-between gap-2 rounded-b-xl border-t px-5 py-3 sm:justify-between'>
          <div className='flex items-center gap-3'>
            {mode === 'bell' && onMarkAllRead && (
              <Button
                type='button'
                variant='ghost'
                size='sm'
                disabled={unreadCount === 0}
                onClick={onMarkAllRead}
                className='gap-1.5'
              >
                <CheckCheck className='size-4' />
                {t('Mark all as read')}
              </Button>
            )}
            <span className='text-muted-foreground text-xs tabular-nums'>
              {t('{{count}} announcements total', { count: totalCount })}
            </span>
          </div>

          {mode === 'home-popup' ? (
            <Button type='button' onClick={onDismissForever}>
              {t('I understand, do not show again')}
            </Button>
          ) : (
            <Button
              type='button'
              size='sm'
              onClick={() => onOpenChange(false)}
            >
              {t('Close')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
