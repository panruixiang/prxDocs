import fs from 'node:fs/promises'
import { README_FILE, CATEGORIES } from './config.js'

export const INDEX_SECTION_TITLE = '## 笔记索引'

function escapeLinkText(text) {
  return String(text).replace(/([\\[\]])/g, '\\$1')
}

function encodeLinkPath(relPath) {
  return String(relPath)
    .split('/')
    .map((segment) => segment.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29'))
    .join('/')
}

function sortByDateDesc(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1
  return a.id.localeCompare(b.id)
}

/** 生成「笔记索引」章节（含 `## 笔记索引` 标题行，末尾带一个空行） */
export function buildIndexSection(notes) {
  const lines = [INDEX_SECTION_TITLE, '']

  for (const category of CATEGORIES.filter((item) => item.key !== 'all')) {
    lines.push(`### ${category.name}`, '')

    const group = notes.filter((note) => note.category === category.key).sort(sortByDateDesc)
    if (!group.length) {
      lines.push('- （暂无）')
    } else {
      for (const note of group) {
        const summary = String(note.summary || '').trim()
        const entry = `- ${note.date} [${escapeLinkText(note.title)}](${encodeLinkPath(note.id)})`
        lines.push(summary ? `${entry} — ${summary}` : entry)
      }
    }
    lines.push('')
  }

  return lines
}

/**
 * 用生成的章节替换 README 中 `## 笔记索引` 到下一个二级标题之间的内容，
 * 其余内容逐字保留；不存在该章节时追加到文件末尾。
 */
export function replaceIndexSection(raw, notes) {
  const eol = raw.includes('\r\n') ? '\r\n' : '\n'
  const lines = raw.split(/\r?\n/)
  const sectionLines = buildIndexSection(notes)

  const start = lines.findIndex((line) => /^##\s+笔记索引\s*$/.test(line))
  if (start === -1) {
    const base = raw.replace(/\s*$/, '')
    return `${base}${eol}${eol}${sectionLines.join(eol)}${eol}`
  }

  let end = lines.findIndex((line, index) => index > start && /^##\s/.test(line))
  if (end === -1) end = lines.length

  return [...lines.slice(0, start), ...sectionLines, ...lines.slice(end)].join(eol)
}

/**
 * 重写 README 的「笔记索引」章节。先写临时文件再原子替换，
 * 失败时清理临时文件，保证不留下损坏的 README。
 */
export async function updateReadmeIndex(notes) {
  const raw = await fs.readFile(README_FILE, 'utf8')
  const next = replaceIndexSection(raw, notes)

  if (next === raw) return { updated: false }

  const tempFile = `${README_FILE}.tmp-${process.pid}-${Date.now()}`
  try {
    await fs.writeFile(tempFile, next, 'utf8')
    await fs.rename(tempFile, README_FILE)
  } catch (error) {
    await fs.unlink(tempFile).catch(() => {})
    throw error
  }

  return { updated: true }
}
