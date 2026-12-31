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
import { Bell } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnnouncementCenterDialog } from '@/components/announcement-center-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { getAnnouncementKey } from '@/hooks/use-notifications'
import type { AnnouncementItem } from '@/lib/announcement-center'
import { cn } from '@/lib/utils'
import { useNotificationStore } from '@/stores/notification-store'

interface NotificationPopoverProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  unreadCount: number
  activeTab?: 'notice' | 'announcements'
  onTabChange?: (tab: 'notice' | 'announcements') => void
  notice: string
  announcements: AnnouncementItem[]
  loading: boolean
  isNoticeUnread?: boolean
  isAnnouncementRead?: (key: string) => boolean
  onMarkSingleNoticeRead?: () => void
  onMarkSingleAnnouncementRead?: (key: string) => void
  onMarkAllRead?: () => void
  className?: string
}

/**
 * Notification bell trigger that opens the unified split-pane
 * Announcement Center dialog.
 */
export function NotificationPopover({
  open,
  onOpenChange,
  unreadCount,
  notice,
  announcements,
  loading,
  isNoticeUnread,
  isAnnouncementRead,
  onMarkSingleNoticeRead,
  onMarkSingleAnnouncementRead,
  onMarkAllRead,
  className,
}: NotificationPopoverProps) {
  const { t } = useTranslation()
  const store = useNotificationStore()

  const resolvedNoticeUnread =
    isNoticeUnread ?? Boolean(notice.trim() && notice.trim() !== store.lastReadNotice)
  const resolvedIsRead = isAnnouncementRead ?? store.isAnnouncementRead
  const resolvedMarkNotice =
    onMarkSingleNoticeRead ??
    (() => {
      if (notice.trim()) store.markNoticeRead(notice)
    })
  const resolvedMarkAnnouncement =
    onMarkSingleAnnouncementRead ??
    ((key: string) => {
      if (key) store.markAnnouncementsRead([key])
    })
  const resolvedMarkAll =
    onMarkAllRead ??
    (() => {
      if (notice.trim()) store.markNoticeRead(notice)
      if (announcements.length > 0) {
        store.markAnnouncementsRead(
          announcements.map((item) =>
            getAnnouncementKey(item as Record<string, unknown>)
          )
        )
      }
    })

  return (
    <>
      <Button
        type='button'
        variant='ghost'
        size='icon'
        onClick={() => onOpenChange(!open)}
        className={cn('relative size-9', className)}
        aria-label={t('Notifications')}
      >
        <Bell className='size-[1.2rem]' />
        {unreadCount > 0 ? (
          <Badge
            variant='destructive'
            className='absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center px-1 text-[10px] font-semibold tabular-nums'
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </Badge>
        ) : null}
      </Button>

      <AnnouncementCenterDialog
        open={open}
        onOpenChange={onOpenChange}
        mode='bell'
        notice={notice}
        announcements={announcements}
        loading={loading}
        isNoticeUnread={resolvedNoticeUnread}
        isAnnouncementRead={resolvedIsRead}
        onMarkSingleNoticeRead={resolvedMarkNotice}
        onMarkSingleAnnouncementRead={resolvedMarkAnnouncement}
        onMarkAllRead={resolvedMarkAll}
      />
    </>
  )
}
