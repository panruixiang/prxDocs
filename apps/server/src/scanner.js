import fs from 'node:fs/promises'
import path from 'node:path'
import matter from 'gray-matter'
import { REPO_ROOT, NOTE_DIRS } from './config.js'

const DATE_NAME_RE = /^(\d{4}-\d{2}-\d{2})/

function pad(n) {
  return String(n).padStart(2, '0')
}

function formatLocalDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function formatUtcDate(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

/** date 缺省兜底：frontmatter -> 文件名前 10 位 -> mtime */
export function normalizeDate(value, filename, mtime) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatUtcDate(value)
  }
  if (typeof value === 'string') {
    const matched = value.match(/\d{4}-\d{2}-\d{2}/)
    if (matched) return matched[0]
  }
  const fromName = filename.match(DATE_NAME_RE)
  if (fromName) return fromName[1]
  return formatLocalDate(new Date(mtime || Date.now()))
}

/** title 缺省兜底：去掉扩展名与日期前缀的文件名 */
export function fallbackTitle(filename) {
  const base = filename.replace(/\.md$/i, '')
  const stripped = base.replace(/^\d{4}-\d{2}-\d{2}-?/, '')
  return stripped || base
}

function normalizeTags(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean)
  }
  if (typeof value === 'string') {
    return value
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

function stripInlineMarkdown(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`+([^`]*)`+/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** summary：正文第一个非标题、非引用、非列表的段落，截断 120 字 */
export function deriveSummary(body) {
  const blocks = String(body || '').split(/\n\s*\n/)
  for (const block of blocks) {
    const text = block.trim()
    if (!text) continue
    if (/^#{1,6}\s/.test(text)) continue
    if (/^>/.test(text)) continue
    if (/^```/.test(text)) continue
    if (/^\|/.test(text)) continue
    if (/^([-*+]|\d+\.)\s/.test(text)) continue
    const cleaned = stripInlineMarkdown(text)
    if (!cleaned) continue
    return cleaned.length > 120 ? `${cleaned.slice(0, 120)}…` : cleaned
  }
  return ''
}

export function stripFrontmatter(content) {
  return String(content || '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
}

function categoryOf(relPath) {
  const normalized = relPath.split(path.sep).join('/')
  const matched = NOTE_DIRS.find(
    ({ dir }) => normalized === dir || normalized.startsWith(`${dir}/`)
  )
  return matched ? matched.category : 'inbox'
}

/** 解析单个 Markdown 文件为索引条目 */
export async function parseNote(absPath, relPath) {
  const [raw, stat] = await Promise.all([fs.readFile(absPath, 'utf8'), fs.stat(absPath)])
  const filename = path.basename(absPath)
  const parsed = matter(raw)
  const data = parsed.data || {}

  const title =
    (typeof data.title === 'string' && data.title.trim()) ||
    (typeof data.title === 'number' ? String(data.title) : '') ||
    fallbackTitle(filename)

  const date = normalizeDate(data.date, filename, stat.mtimeMs)
  const tags = normalizeTags(data.tags)
  const source = typeof data.source === 'string' ? data.source.trim() : ''
  const status =
    typeof data.status === 'string' && data.status.trim()
      ? data.status.trim().toLowerCase()
      : 'inbox'

  const body = parsed.content || ''
  const summary = deriveSummary(body)
  const wordCount = body.replace(/\s/g, '').length

  return {
    id: relPath.split(path.sep).join('/'),
    title: String(title).trim(),
    date,
    tags,
    source,
    status,
    category: categoryOf(relPath),
    summary,
    wordCount,
    mtime: stat.mtimeMs,
    content: raw
  }
}

async function walk(dirAbs, collected) {
  let entries
  try {
    entries = await fs.readdir(dirAbs, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const abs = path.join(dirAbs, entry.name)
    if (entry.isDirectory()) {
      await walk(abs, collected)
      continue
    }
    if (!entry.isFile() || !/\.md$/i.test(entry.name)) continue
    if (/^readme\.md$/i.test(entry.name)) continue
    collected.push(abs)
  }
}

/** 扫描 notes/ 与 inbox/，生成索引对象 */
export async function scanNotes() {
  const files = []
  for (const { dir } of NOTE_DIRS) {
    await walk(path.join(REPO_ROOT, dir), files)
  }

  const notes = []
  for (const abs of files) {
    const rel = path.relative(REPO_ROOT, abs)
    try {
      notes.push(await parseNote(abs, rel))
    } catch (error) {
      console.warn(`[scanner] 跳过无法解析的文件 ${rel}: ${error.message}`)
    }
  }

  notes.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    return a.id.localeCompare(b.id)
  })

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    notes
  }
}
