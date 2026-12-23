import { stripFrontmatter } from './scanner.js'

/** 空格分隔多个关键词，任一命中即匹配 */
export function parseKeywords(q) {
  return String(q || '')
    .toLowerCase()
    .split(/\s+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

/** 计算关键词在文本中的所有命中区间（已合并重叠） */
export function findRanges(text, keywords, limit = 50) {
  if (!text || !keywords.length) return []
  const lower = text.toLowerCase()
  const ranges = []

  for (const keyword of keywords) {
    if (!keyword) continue
    let from = 0
    while (ranges.length < limit) {
      const index = lower.indexOf(keyword, from)
      if (index === -1) break
      ranges.push([index, index + keyword.length])
      from = index + Math.max(keyword.length, 1)
    }
  }

  ranges.sort((a, b) => a[0] - b[0])
  const merged = []
  for (const range of ranges) {
    const last = merged[merged.length - 1]
    if (last && range[0] <= last[1]) {
      last[1] = Math.max(last[1], range[1])
    } else {
      merged.push([...range])
    }
  }
  return merged
}

function firstMatchIndex(text, keywords) {
  const lower = text.toLowerCase()
  let best = -1
  for (const keyword of keywords) {
    const index = lower.indexOf(keyword)
    if (index !== -1 && (best === -1 || index < best)) best = index
  }
  return best
}

/** 生成命中片段，ranges 由后端计算，前端只按区间高亮 */
export function buildSnippets(note, keywords) {
  const snippets = []

  const titleRanges = findRanges(note.title, keywords)
  if (titleRanges.length) {
    snippets.push({ field: 'title', text: note.title, ranges: titleRanges })
  }

  const tagsText = (note.tags || []).join(' · ')
  const tagsRanges = findRanges(tagsText, keywords)
  if (tagsRanges.length) {
    snippets.push({ field: 'tags', text: tagsText, ranges: tagsRanges })
  }

  const body = stripFrontmatter(note.content)
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
  const matchIndex = firstMatchIndex(body, keywords)
  if (matchIndex !== -1) {
    const start = Math.max(0, matchIndex - 60)
    const end = Math.min(body.length, matchIndex + 120)
    let text = body.slice(start, end).replace(/\s+/g, ' ').trim()
    if (start > 0) text = `…${text}`
    if (end < body.length) text = `${text}…`
    snippets.push({ field: 'content', text, ranges: findRanges(text, keywords) })
  }

  return snippets
}
