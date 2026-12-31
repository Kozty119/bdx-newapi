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
import { useMemo, useState } from 'react'

import { AnnouncementCenterDialog } from '@/components/announcement-center-dialog'
import { getAnnouncementKey, useNotifications } from '@/hooks/use-notifications'
import { useNotificationStore } from '@/stores/notification-store'

const HOME_ANNOUNCEMENT_DISMISSED_KEY = 'bdx_home_announcement_dismissed'

type AnnouncementRecord = Record<string, unknown>

function computeAnnouncementFingerprint(
  notice: string,
  announcements: AnnouncementRecord[]
): string {
  const normalizedNotice = notice.trim()
  const normalizedAnnouncements = announcements.map((item) => ({
    id: item.id ?? null,
    type: typeof item.type === 'string' ? item.type : '',
    content: typeof item.content === 'string' ? item.content.trim() : '',
    extra: typeof item.extra === 'string' ? item.extra.trim() : '',
    publishDate: typeof item.publishDate === 'string' ? item.publishDate : '',
  }))
  return JSON.stringify({
    notice: normalizedNotice,
    announcements: normalizedAnnouncements,
  })
}

function readDismissedFingerprint(): string | null {
  try {
    return window.localStorage.getItem(HOME_ANNOUNCEMENT_DISMISSED_KEY)
  } catch {
    return null
  }
}

function writeDismissedFingerprint(fingerprint: string): void {
  try {
    window.localStorage.setItem(HOME_ANNOUNCEMENT_DISMISSED_KEY, fingerprint)
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function HomeAnnouncementDialog() {
  const notifications = useNotifications()
  const { notice, announcements, loading } = notifications
  const { markNoticeRead, markAnnouncementsRead } = useNotificationStore()
  const [closedFingerprint, setClosedFingerprint] = useState<string | null>(
    null
  )

  const hasContent = Boolean(notice.trim()) || announcements.length > 0
  const fingerprint = useMemo(
    () =>
      hasContent ? computeAnnouncementFingerprint(notice, announcements) : '',
    [hasContent, notice, announcements]
  )

  const open =
    !loading &&
    hasContent &&
    closedFingerprint !== fingerprint &&
    readDismissedFingerprint() !== fingerprint

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && fingerprint) {
      setClosedFingerprint(fingerprint)
    }
  }

  const handleDismissForever = () => {
    if (fingerprint) {
      writeDismissedFingerprint(fingerprint)
      setClosedFingerprint(fingerprint)
    }
    if (notice.trim()) {
      markNoticeRead(notice)
    }
    if (announcements.length > 0) {
      markAnnouncementsRead(announcements.map((item) => getAnnouncementKey(item)))
    }
  }

  if (!hasContent) return null

  return (
    <AnnouncementCenterDialog
      open={open}
      onOpenChange={handleOpenChange}
      mode='home-popup'
      notice={notice}
      announcements={announcements}
      loading={loading}
      isNoticeUnread={notifications.isNoticeUnread ?? true}
      isAnnouncementRead={notifications.isAnnouncementRead ?? (() => false)}
      onMarkSingleNoticeRead={
        notifications.markSingleNoticeRead ??
        (() => {
          if (notice.trim()) markNoticeRead(notice)
        })
      }
      onMarkSingleAnnouncementRead={
        notifications.markSingleAnnouncementRead ??
        ((key: string) => {
          if (key) markAnnouncementsRead([key])
        })
      }
      onMarkAllRead={
        notifications.markAllAsRead ??
        (() => {
          if (notice.trim()) markNoticeRead(notice)
          if (announcements.length > 0) {
            markAnnouncementsRead(
              announcements.map((item) => getAnnouncementKey(item))
            )
          }
        })
      }
      onDismissForever={handleDismissForever}
    />
  )
}
