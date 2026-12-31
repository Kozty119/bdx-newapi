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
import { describe, expect, it } from 'vitest'

import {
  buildAnnouncementEntries,
  detectAnnouncementCategory,
  extractTitleAndSummary,
  groupEntriesByMonth,
} from '../announcement-center'

describe('announcement-center helpers', () => {
  it('auto-detects categories from bracket prefixes and keywords', () => {
    expect(detectAnnouncementCategory('### 【调价】元旦返利活动\n详情')).toBe(
      'pricing'
    )
    expect(detectAnnouncementCategory('[pricing] New tier discounts')).toBe(
      'pricing'
    )
    expect(detectAnnouncementCategory('【模型】Claude Opus 4.6 上线')).toBe(
      'model'
    )
    expect(detectAnnouncementCategory('[Model] Added gpt-5.4')).toBe('model')
    expect(detectAnnouncementCategory('【系统】凌晨例行维护通知')).toBe(
      'system'
    )
    expect(detectAnnouncementCategory('普通文本公告')).toBe('system')
  })

  it('extracts clean title and summary without markdown noise or duplicate prefix', () => {
    const parsed = extractTitleAndSummary(
      '<!-- lang:zh -->\n### 【调价】元旦充值返利活动\n---\n全员立享 **10%** 返利\n| a | b |\n| --- | --- |',
      'Fallback'
    )
    expect(parsed.title).toBe('元旦充值返利活动')
    expect(parsed.summary).toBe('全员立享 10% 返利')
  })

  it('builds pinned notice + month-grouped announcement entries', () => {
    const { pinnedNotice, items } = buildAnnouncementEntries({
      notice: '# 站点公告\n欢迎使用',
      announcements: [
        {
          id: 1,
          content: '【调价】分组倍率调整\n说明内容',
          publishDate: '2026-12-23T10:00:00Z',
        },
        {
          id: 2,
          content: '【模型】新模型上线\n支持流式输出',
          publishDate: '2026-12-10T10:00:00Z',
        },
        {
          id: 3,
          content: '安全提醒\n请勿泄露密钥',
          publishDate: '2026-11-18T10:00:00Z',
        },
      ],
      isNoticeUnread: true,
      isAnnouncementRead: (key) => key === 'id:2',
      getKey: (item) => `id:${String(item.id)}`,
      locale: 'zh-CN',
      fallbackNoticeTitle: '站点通知',
      fallbackAnnouncementTitle: '系统公告',
    })

    expect(pinnedNotice?.unread).toBe(true)
    expect(pinnedNotice?.title).toBe('站点公告')
    expect(items.map((i) => i.category)).toEqual(['pricing', 'model', 'system'])
    expect(items.map((i) => i.unread)).toEqual([true, false, true])

    const months = groupEntriesByMonth(items)
    expect(months.map((m) => m.monthLabel)).toEqual(['2026年12月', '2026年11月'])
    expect(months[0].items).toHaveLength(2)
    expect(months[1].items).toHaveLength(1)
  })
})
