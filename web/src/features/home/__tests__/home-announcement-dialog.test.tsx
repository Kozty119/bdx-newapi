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
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HomeAnnouncementDialog } from '../components/home-announcement-dialog'

const HOME_ANNOUNCEMENT_DISMISSED_KEY = 'bdx_home_announcement_dismissed'

const mockNotifications = vi.fn()
const mockMarkNoticeRead = vi.fn()
const mockMarkAnnouncementsRead = vi.fn()

vi.mock('@/hooks/use-notifications', () => ({
  getAnnouncementKey: (item: Record<string, unknown>) =>
    item.id != null ? `id:${item.id}` : `content:${String(item.content ?? '')}`,
  useNotifications: () => mockNotifications(),
}))

vi.mock('@/stores/notification-store', () => ({
  useNotificationStore: () => ({
    markNoticeRead: mockMarkNoticeRead,
    markAnnouncementsRead: mockMarkAnnouncementsRead,
  }),
}))

function createStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => store.clear(),
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createStorage())
  mockMarkNoticeRead.mockClear()
  mockMarkAnnouncementsRead.mockClear()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('HomeAnnouncementDialog', () => {
  it('stays hidden when both notice and announcements are empty', () => {
    mockNotifications.mockReturnValue({
      notice: '',
      announcements: [],
      loading: false,
    })
    render(<HomeAnnouncementDialog />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('auto-opens when content exists and dismisses permanently on confirm', async () => {
    const user = userEvent.setup()
    mockNotifications.mockReturnValue({
      notice: 'Spring promo live now!',
      announcements: [
        { id: 7, type: 'ongoing', content: 'Claude pool x0.6' },
      ],
      loading: false,
    })
    const { unmount } = render(<HomeAnnouncementDialog />)

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeVisible()
    expect(
      within(screen.getByRole('article')).getByText('Spring promo live now!')
    ).toBeVisible()
    await user.click(
      within(screen.getByRole('complementary')).getByRole('button', {
        name: /Claude pool x0\.6/,
      })
    )
    expect(
      within(screen.getByRole('article')).getByText('Claude pool x0.6')
    ).toBeVisible()

    await user.click(
      screen.getByRole('button', { name: 'I understand, do not show again' })
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    expect(
      window.localStorage.getItem(HOME_ANNOUNCEMENT_DISMISSED_KEY)
    ).toBeTruthy()
    expect(mockMarkNoticeRead).toHaveBeenCalledWith('Spring promo live now!')
    expect(mockMarkAnnouncementsRead).toHaveBeenCalledWith(['id:7'])

    unmount()
    render(<HomeAnnouncementDialog />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('re-opens when notice or announcement content changes', async () => {
    const user = userEvent.setup()
    mockNotifications.mockReturnValue({
      notice: 'Promo v1',
      announcements: [],
      loading: false,
    })
    const { unmount } = render(<HomeAnnouncementDialog />)
    await screen.findByRole('dialog')
    await user.click(
      screen.getByRole('button', { name: 'I understand, do not show again' })
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    unmount()

    mockNotifications.mockReturnValue({
      notice: 'Promo v2',
      announcements: [],
      loading: false,
    })
    render(<HomeAnnouncementDialog />)
    expect(await screen.findByRole('dialog')).toBeVisible()
    expect(
      within(screen.getByRole('article')).getByText('Promo v2')
    ).toBeVisible()
  })

  it('does not permanently dismiss when closed via the close button', async () => {
    const user = userEvent.setup()
    mockNotifications.mockReturnValue({
      notice: 'Temporary close test',
      announcements: [],
      loading: false,
    })
    const { unmount } = render(<HomeAnnouncementDialog />)
    await screen.findByRole('dialog')
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(
      window.localStorage.getItem(HOME_ANNOUNCEMENT_DISMISSED_KEY)
    ).toBeNull()

    unmount()
    render(<HomeAnnouncementDialog />)
    expect(await screen.findByRole('dialog')).toBeVisible()
  })
})
