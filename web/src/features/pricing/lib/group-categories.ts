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
import { toc } from '@lobehub/icons/es/toc'

type TocEntry = {
  id: string
  iconName: string
}

export type PricingGroupBucket = {
  key: string
  family: string | null
  iconName?: string
  groups: string[]
}

const TOC_BY_LOWER = new Map<string, TocEntry>(
  toc.map((item) => [
    item.id.toLowerCase(),
    {
      id: item.id,
      iconName: item.param?.hasColor ? `${item.id}.Color` : item.id,
    },
  ])
)

const FAMILY_ICON_ALIASES: Record<string, string[]> = {
  codex: ['Codex', 'OpenAI'],
  gpt: ['OpenAI'],
  chatgpt: ['OpenAI'],
  openai: ['OpenAI'],
  claude: ['Claude', 'Anthropic'],
  anthropic: ['Claude', 'Anthropic'],
  gemini: ['Gemini', 'Google'],
  google: ['Gemini', 'Google'],
  vertex: ['VertexAI', 'Gemini', 'Google'],
  deepseek: ['DeepSeek'],
  国模: ['DeepSeek'],
  grok: ['Grok', 'XAI'],
  xai: ['Grok', 'XAI'],
  qwen: ['Qwen'],
  glm: ['Zhipu', 'ChatGLM'],
  kimi: ['Kimi', 'Moonshot'],
  minimax: ['Minimax'],
  生图: ['Dalle', 'Midjourney', 'Flux', 'OpenAI'],
  绘图: ['Dalle', 'Midjourney', 'Flux', 'OpenAI'],
  次数: ['Claude', 'Anthropic'],
}

const GROUP_PREFIX_RE = /^(?:【([^】]+)】|\[([^\]]+)\])\s*/

export function parseGroupPrefix(groupName: string): string | null {
  const match = groupName.trim().match(GROUP_PREFIX_RE)
  if (!match) return null
  const raw = (match[1] ?? match[2] ?? '').trim()
  return raw.length > 0 ? raw : null
}

function lookupIconName(token: string | undefined): string | undefined {
  if (!token) return undefined
  const candidates = FAMILY_ICON_ALIASES[token]
  if (candidates) {
    for (const candidate of candidates) {
      const entry = TOC_BY_LOWER.get(candidate.toLowerCase())
      if (entry) return entry.iconName
    }
  }
  return TOC_BY_LOWER.get(token)?.iconName
}

export function resolveGroupFamilyIconName(
  family: string | null
): string | undefined {
  if (!family) return undefined
  const compact = family.replaceAll(/\s+/g, '').toLowerCase()
  const direct = lookupIconName(compact)
  if (direct) return direct
  const firstToken = family.trim().split(/\s+/)[0]?.toLowerCase()
  return lookupIconName(firstToken)
}

function formatFamilyTitle(rawPrefix: string): string {
  if (/^[a-z0-9]+$/.test(rawPrefix)) {
    const entry = TOC_BY_LOWER.get(rawPrefix)
    if (entry) return entry.id
  }
  return rawPrefix
}

export function groupPricingGroups(groups: string[]): PricingGroupBucket[] {
  const buckets = new Map<string, PricingGroupBucket>()
  const unprefixed: string[] = []

  for (const group of groups) {
    const rawPrefix = parseGroupPrefix(group)
    if (!rawPrefix) {
      unprefixed.push(group)
      continue
    }

    const key = rawPrefix.toLowerCase()
    const existing = buckets.get(key)
    if (existing) {
      existing.groups.push(group)
      continue
    }

    buckets.set(key, {
      key,
      family: formatFamilyTitle(rawPrefix),
      iconName: resolveGroupFamilyIconName(rawPrefix),
      groups: [group],
    })
  }

  const result = [...buckets.values()]
  if (unprefixed.length > 0) {
    result.push({
      key: '__other__',
      family: null,
      groups: unprefixed,
    })
  }
  return result
}
