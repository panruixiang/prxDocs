import fs from 'node:fs/promises'
import path from 'node:path'
import { REPO_ROOT, CATEGORIES, STATUSES } from './config.js'
import { scanNotes, parseNote, stripFrontmatter } from './scanner.js'
import { updateReadmeIndex } from './readme.js'
import { parseKeywords, buildSnippets } from './search.js'
import { prisma } from './db.js'

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const NOTE_INCLUDE = { tags: { include: { tag: true } } }
const MAX_NOTE_BYTES = 2 * 1024 * 1024

let lastSyncedAt = null

function tagNames(note) {
  return (note.tags || [])
    .map((item) => (typeof item === 'string' ? item : item?.tag?.name))
    .filter(Boolean)
}

function listItem(note) {
  return {
    id: note.id,
    title: note.title,
    date: note.date,
    tags: tagNames(note),
    source: note.source || '',
    status: note.status,
    category: note.category,
    summary: note.summary || '',
    wordCount: note.wordCount || 0,
    mtime: note.mtime || 0
  }
}

function noteData(note) {
  return {
    title: note.title,
    date: note.date,
    status: note.status,
    category: note.category,
    source: note.source || '',
    summary: note.summary || '',
    wordCount: note.wordCount || 0,
    content: stripFrontmatter(note.content || ''),
    mtime: note.mtime || 0,
    size: Buffer.byteLength(note.content || '', 'utf8')
  }
}

function tagWrites(names) {
  return names.map((name) => ({
    tag: { connectOrCreate: { where: { name }, create: { name } } }
  }))
}

/** 把一条解析后的笔记写入索引表（含标签关系） */
async function upsertNote(tx, note) {
  const names = [...new Set(tagNames(note))]
  const data = noteData(note)
  await tx.note.upsert({
    where: { id: note.id },
    create: { id: note.id, ...data, tags: { create: tagWrites(names) } },
    update: { ...data, tags: { deleteMany: {}, create: tagWrites(names) } }
  })
}

/** 扫描磁盘并全量对齐数据库：新增/更新/删除，同时清理孤立标签 */
async function syncFromDisk() {
  const index = await scanNotes()
  const ids = index.notes.map((note) => note.id)

  await prisma.$transaction(
    async (tx) => {
      for (const note of index.notes) {
        await upsertNote(tx, note)
      }
      await tx.note.deleteMany({ where: { id: { notIn: ids } } })
      await tx.tag.deleteMany({ where: { notes: { none: {} } } })
    },
    { timeout: 60000 }
  )

  lastSyncedAt = new Date().toISOString()
  return index
}

async function allNotes() {
  return prisma.note.findMany({ orderBy: { date: 'desc' } })
}

/** 启动时扫描并同步索引（不改 README） */
export async function initIndex() {
  const index = await syncFromDisk()
  return { noteCount: index.notes.length, generatedAt: lastSyncedAt }
}

/** 手动重建：扫描 -> 全文同步数据库 -> 重写 README 索引章节 */
export async function rebuildIndex() {
  const started = Date.now()
  const index = await syncFromDisk()
  const { updated } = await updateReadmeIndex(await allNotes())
  return {
    noteCount: index.notes.length,
    generatedAt: lastSyncedAt,
    elapsedMs: Date.now() - started,
    readmeUpdated: updated
  }
}

export async function getMeta() {
  const [noteCount, groups, tags] = await Promise.all([
    prisma.note.count(),
    prisma.note.groupBy({ by: ['category'], _count: { _all: true } }),
    prisma.tag.findMany({ include: { _count: { select: { notes: true } } } })
  ])

  const categoryCount = new Map(groups.map((group) => [group.category, group._count._all]))
  const tagItems = tags
    .filter((tag) => tag._count.notes > 0)
    .sort((a, b) => b._count.notes - a._count.notes || a.name.localeCompare(b.name, 'zh'))
    .map((tag) => ({ name: tag.name, count: tag._count.notes }))

  return {
    categories: CATEGORIES.map((category) => ({
      key: category.key,
      name: category.name,
      count: category.key === 'all' ? noteCount : categoryCount.get(category.key) || 0
    })),
    tags: tagItems,
    statuses: STATUSES,
    noteCount,
    generatedAt: lastSyncedAt
  }
}

function normalizeSort(sort) {
  return ['date_desc', 'date_asc', 'updated_desc'].includes(sort) ? sort : 'date_desc'
}

function buildOrderBy(sort) {
  if (sort === 'date_asc') return [{ date: 'asc' }, { id: 'asc' }]
  if (sort === 'updated_desc') return [{ mtime: 'desc' }, { date: 'asc' }]
  return [{ date: 'desc' }, { id: 'asc' }]
}

function toArray(value) {
  if (Array.isArray(value)) return value
  if (typeof value === 'string' && value.trim()) return value.split(',').map((item) => item.trim())
  return []
}

/** 关键词按 AND 组合，每个关键词可命中标题、摘要、正文或标签 */
function buildKeywordFilter(keywords) {
  return {
    AND: keywords.map((keyword) => ({
      OR: [
        { title: { contains: keyword } },
        { summary: { contains: keyword } },
        { content: { contains: keyword } },
        { tags: { some: { tag: { name: { contains: keyword } } } } }
      ]
    }))
  }
}

export async function queryNotes(params = {}) {
  const keywords = parseKeywords(params.q)
  const category = params.category && params.category !== 'all' ? params.category : ''
  const status = params.status && params.status !== 'all' ? params.status : ''
  const tags = toArray(params.tags).filter(Boolean)

  const where = {
    ...(category ? { category } : {}),
    ...(status ? { status } : {}),
    ...(tags.length ? { tags: { some: { tag: { name: { in: tags } } } } } : {}),
    ...(keywords.length ? buildKeywordFilter(keywords) : {})
  }

  const pageSize = Math.min(Math.max(Number(params.pageSize) || 20, 1), 100)
  const total = await prisma.note.count({ where })
  const pageCount = Math.max(Math.ceil(total / pageSize), 1)
  const page = Math.min(Math.max(Number(params.page) || 1, 1), pageCount)

  const rows = await prisma.note.findMany({
    where,
    include: NOTE_INCLUDE,
    orderBy: buildOrderBy(normalizeSort(params.sort)),
    skip: (page - 1) * pageSize,
    take: pageSize
  })

  const items = rows.map((row) => {
    const item = listItem(row)
    if (keywords.length) item.snippets = buildSnippets({ ...item, content: row.content }, keywords)
    return item
  })

  return { total, page, pageSize, items, generatedAt: lastSyncedAt }
}

const ASSET_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.avif'])

export function resolveAssetPath(relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) {
    throw new HttpError(400, '缺少 path 参数')
  }
  const input = relPath.trim().split('\\').join('/')
  if (input.includes('\0')) throw new HttpError(400, '非法路径')
  if (!ASSET_EXTS.has(path.extname(input).toLowerCase())) {
    throw new HttpError(400, '只允许读取图片文件')
  }

  const abs = path.resolve(REPO_ROOT, input)
  const rootWithSep = REPO_ROOT.endsWith(path.sep) ? REPO_ROOT : `${REPO_ROOT}${path.sep}`
  if (!abs.startsWith(rootWithSep)) {
    throw new HttpError(400, '路径越界')
  }
  return abs
}

function resolveNotePath(relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) {
    throw new HttpError(400, '缺少 path 参数')
  }
  const input = relPath.trim()
  if (input.includes('\0')) throw new HttpError(400, '非法路径')
  if (!/\.md$/i.test(input)) throw new HttpError(400, '只允许读取 .md 文件')

  const abs = path.resolve(REPO_ROOT, input)
  const rootWithSep = REPO_ROOT.endsWith(path.sep) ? REPO_ROOT : `${REPO_ROOT}${path.sep}`
  if (abs !== REPO_ROOT && !abs.startsWith(rootWithSep)) {
    throw new HttpError(400, '路径越界')
  }
  return abs
}

export async function getNoteDetail(relPath) {
  const abs = resolveNotePath(relPath)

  let stat
  try {
    stat = await fs.stat(abs)
  } catch {
    throw new HttpError(404, '笔记不存在')
  }
  if (!stat.isFile()) throw new HttpError(404, '笔记不存在')

  const rel = path.relative(REPO_ROOT, abs)
  const id = rel.split(path.sep).join('/')
  const content = await fs.readFile(abs, 'utf8')

  let row = await prisma.note.findUnique({ where: { id }, include: NOTE_INCLUDE })
  if (!row) {
    const parsed = await parseNote(abs, rel)
    await prisma.$transaction((tx) => upsertNote(tx, parsed))
    row = await prisma.note.findUnique({ where: { id }, include: NOTE_INCLUDE })
  }

  return { ...listItem(row), content }
}

/** 保存笔记：原子写回 Markdown 文件 -> 更新索引 -> 刷新 README 索引 */
export async function saveNote(relPath, content) {
  if (typeof content !== 'string') {
    throw new HttpError(400, 'content 必须是字符串')
  }
  if (Buffer.byteLength(content, 'utf8') > MAX_NOTE_BYTES) {
    throw new HttpError(413, '笔记内容过大（上限 2MB）')
  }

  const abs = resolveNotePath(relPath)
  let stat
  try {
    stat = await fs.stat(abs)
  } catch {
    throw new HttpError(404, '笔记不存在')
  }
  if (!stat.isFile()) throw new HttpError(404, '笔记不存在')

  const tempFile = `${abs}.tmp-${process.pid}-${Date.now()}`
  try {
    await fs.writeFile(tempFile, content, 'utf8')
    await fs.rename(tempFile, abs)
  } catch (error) {
    await fs.unlink(tempFile).catch(() => {})
    throw error
  }

  const rel = path.relative(REPO_ROOT, abs)
  const parsed = await parseNote(abs, rel)
  await prisma.$transaction((tx) => upsertNote(tx, parsed))
  lastSyncedAt = new Date().toISOString()

  await updateReadmeIndex(await allNotes())

  const row = await prisma.note.findUnique({ where: { id: parsed.id }, include: NOTE_INCLUDE })
  return { ...listItem(row), content }
}
