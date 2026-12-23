import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/** 仓库根目录（apps/server/src -> ../../..） */
export const REPO_ROOT = path.resolve(__dirname, '../../..')

export const PORT = Number(process.env.PORT) || 4000

export const README_FILE = path.join(REPO_ROOT, 'README.md')

/** 分类定义：sidebar 顺序即此顺序 */
export const CATEGORIES = [
  { key: 'all', name: '全部' },
  { key: 'tech', name: '技术', dir: 'notes/tech' },
  { key: 'product', name: '产品', dir: 'notes/product' },
  { key: 'reading', name: '阅读', dir: 'notes/reading' },
  { key: 'life', name: '生活', dir: 'notes/life' },
  { key: 'inbox', name: '收件箱', dir: 'inbox' }
]

/** 需要扫描的目录，category 由目录推导 */
export const NOTE_DIRS = CATEGORIES.filter((c) => c.key !== 'all').map((c) => ({
  category: c.key,
  dir: c.dir
}))

export const STATUSES = ['inbox', 'draft', 'evergreen']

export const SORTS = ['date_desc', 'date_asc', 'updated_desc']
