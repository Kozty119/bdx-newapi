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
import { formatDateTimeObject } from '@/lib/time'

export type AnnouncementItem = {
  id?: number | string
  type?: string
  content?: string
  extra?: string
  publishDate?: string | Date
}

export type AnnouncementCategory = 'all' | 'system' | 'pricing' | 'model'

export type AnnouncementCategoryKey = Exclude<AnnouncementCategory, 'all'>

export type AnnouncementEntry = {
  id: string
  kind: 'notice' | 'announcement'
  category: AnnouncementCategoryKey
  title: string
  summary: string
  content: string
  extra?: string
  type?: string
  publishDate?: string
  dateLabel: string
  monthKey: string
  monthLabel: string
  unread: boolean
}

export type AnnouncementMonthGroup = {
  monthKey: string
  monthLabel: string
  items: AnnouncementEntry[]
}

const BRACKET_PREFIX_RE = /^(?:【([^】]+)】|\[([^\]]+)\])\s*/
const MARKDOWN_PREFIX_RE = /^[#>*\-\s]+/
const RULE_LINE_RE = /^[-*_]{3,}$/
const HTML_COMMENT_LINE_RE = /^<!--.*-->$/
const TABLE_SEPARATOR_RE = /^\|?[\s:|-]+\|?$/

const PRICING_PREFIX_RE =
  /调价|价格|定价|活动|优惠|充值|折扣|返利|pricing|price|promo/i
const MODEL_PREFIX_RE = /模型|上新|新增|下线|model/i
const SYSTEM_PREFIX_RE = /系统|维护|通知|安全|system|notice/i

const PRICING_KEYWORD_RE =
  /调价|降价|涨价|倍率|返利|优惠|充值活动|折扣|pricing/i
const MODEL_KEYWORD_RE =
  /新模型|模型上线|模型更新|新增模型|模型下线|model update/i

function stripMarkdownSyntax(line: string): string {
  return line
    .replaceAll(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replaceAll(/[*_`~]/g, '')
    .replace(MARKDOWN_PREFIX_RE, '')
    .trim()
}

function getContentLines(rawContent: string): string[] {
  return rawContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !RULE_LINE_RE.test(line) &&
        !HTML_COMMENT_LINE_RE.test(line)
    )
}

export function detectAnnouncementCategory(
  rawContent: string
): AnnouncementCategoryKey {
  const firstLine = getContentLines(rawContent)[0] ?? ''
  const cleaned = firstLine.replace(MARKDOWN_PREFIX_RE, '').trim()
  const match = cleaned.match(BRACKET_PREFIX_RE)
  if (match) {
    const prefix = (match[1] ?? match[2] ?? '').trim()
    if (PRICING_PREFIX_RE.test(prefix)) return 'pricing'
    if (MODEL_PREFIX_RE.test(prefix)) return 'model'
    if (SYSTEM_PREFIX_RE.test(prefix)) return 'system'
  }
  if (PRICING_KEYWORD_RE.test(cleaned)) return 'pricing'
  if (MODEL_KEYWORD_RE.test(cleaned)) return 'model'
  return 'system'
}

export function extractTitleAndSummary(
  rawContent: string,
  fallbackTitle: string
): { title: string; summary: string } {
  const lines = getContentLines(rawContent)
  if (lines.length === 0) {
    return { title: fallbackTitle, summary: '' }
  }

  const rawFirst = stripMarkdownSyntax(lines[0])
  const strippedFirst = rawFirst.replace(BRACKET_PREFIX_RE, '').trim()
  const title = strippedFirst || rawFirst || fallbackTitle

  let summary = ''
  for (let i = 1; i < lines.length; i += 1) {
    const candidateLine = lines[i]
    if (TABLE_SEPARATOR_RE.test(candidateLine)) continue
    const cleaned = stripMarkdownSyntax(candidateLine)
    if (!cleaned) continue
    summary = cleaned
    break
  }

  return { title, summary }
}

function formatDateMeta(
  rawDate: string | Date | undefined,
  locale: string
): {
  publishDate?: string
  dateLabel: string
  monthKey: string
  monthLabel: string
} {
  if (!rawDate) {
    return {
      dateLabel: '',
      monthKey: 'undated',
      monthLabel: '',
    }
  }
  const parsed = new Date(rawDate)
  if (Number.isNaN(parsed.getTime())) {
    return {
      publishDate: typeof rawDate === 'string' ? rawDate : undefined,
      dateLabel: '',
      monthKey: 'undated',
      monthLabel: '',
    }
  }
  const year = parsed.getFullYear()
  const month = String(parsed.getMonth() + 1).padStart(2, '0')
  const day = String(parsed.getDate()).padStart(2, '0')
  const monthKey = `${year}-${month}`
  const monthLabel = locale.toLowerCase().startsWith('zh')
    ? `${year}年${Number(month)}月`
    : monthKey
  return {
    publishDate: formatDateTimeObject(parsed),
    dateLabel: `${month}-${day}`,
    monthKey,
    monthLabel,
  }
}

export function buildAnnouncementEntries(params: {
  notice: string
  announcements: AnnouncementItem[]
  isNoticeUnread: boolean
  isAnnouncementRead: (key: string) => boolean
  getKey: (item: Record<string, unknown>) => string
  locale: string
  fallbackNoticeTitle: string
  fallbackAnnouncementTitle: string
}): {
  pinnedNotice: AnnouncementEntry | null
  items: AnnouncementEntry[]
} {
  const trimmedNotice = params.notice.trim()
  let pinnedNotice: AnnouncementEntry | null = null

  if (trimmedNotice) {
    const { title, summary } = extractTitleAndSummary(
      trimmedNotice,
      params.fallbackNoticeTitle
    )
    pinnedNotice = {
      id: 'notice:pinned',
      kind: 'notice',
      category: 'system',
      title,
      summary,
      content: trimmedNotice,
      dateLabel: '',
      monthKey: 'pinned',
      monthLabel: '',
      unread: params.isNoticeUnread,
    }
  }

  const items: AnnouncementEntry[] = params.announcements.map((raw) => {
    const content = typeof raw.content === 'string' ? raw.content.trim() : ''
    const extra =
      typeof raw.extra === 'string' && raw.extra.trim()
        ? raw.extra.trim()
        : undefined
    const key = params.getKey(raw as Record<string, unknown>)
    const { title, summary } = extractTitleAndSummary(
      content,
      params.fallbackAnnouncementTitle
    )
    const dateMeta = formatDateMeta(raw.publishDate, params.locale)

    return {
      id: key,
      kind: 'announcement',
      category: detectAnnouncementCategory(content),
      title,
      summary,
      content,
      extra,
      type: typeof raw.type === 'string' ? raw.type : undefined,
      publishDate: dateMeta.publishDate,
      dateLabel: dateMeta.dateLabel,
      monthKey: dateMeta.monthKey,
      monthLabel: dateMeta.monthLabel,
      unread: !params.isAnnouncementRead(key),
    }
  })

  return { pinnedNotice, items }
}

export function groupEntriesByMonth(
  items: AnnouncementEntry[]
): AnnouncementMonthGroup[] {
  const groups = new Map<string, AnnouncementMonthGroup>()
  for (const item of items) {
    const existing = groups.get(item.monthKey)
    if (existing) {
      existing.items.push(item)
      continue
    }
    groups.set(item.monthKey, {
      monthKey: item.monthKey,
      monthLabel: item.monthLabel,
      items: [item],
    })
  }
  return [...groups.values()]
}
