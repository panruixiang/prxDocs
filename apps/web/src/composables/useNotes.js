import { reactive } from 'vue'
import { ElMessage } from 'element-plus'
import {
  fetchHealth,
  fetchMeta,
  fetchNotes,
  fetchNoteDetail,
  rebuildIndex,
  saveNote
} from '../api/notes.js'

const DEFAULT_PAGE_SIZE = 20

const defaultFilters = () => ({
  category: 'all',
  q: '',
  tags: [],
  status: 'all',
  sort: 'date_desc',
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE
})

const state = reactive({
  health: { status: 'checking', ok: false, version: '' },
  meta: { categories: [], tags: [], statuses: [], noteCount: 0, generatedAt: null },
  filters: defaultFilters(),
  list: { items: [], total: 0, loading: false, error: '' },
  selection: { path: '', detail: null, loading: false, saving: false },
  rebuilding: false
})

let searchTimer = null
let initialized = false

function readFiltersFromUrl() {
  const search = new URLSearchParams(window.location.search)
  const page = Number(search.get('page'))
  return {
    category: search.get('category') || 'all',
    q: search.get('q') || '',
    tags: (search.get('tags') || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    status: search.get('status') || 'all',
    sort: search.get('sort') || 'date_desc',
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: DEFAULT_PAGE_SIZE
  }
}

function writeFiltersToUrl() {
  const filters = state.filters
  const search = new URLSearchParams()
  if (filters.category !== 'all') search.set('category', filters.category)
  if (filters.q) search.set('q', filters.q)
  if (filters.tags.length) search.set('tags', filters.tags.join(','))
  if (filters.status !== 'all') search.set('status', filters.status)
  if (filters.sort !== 'date_desc') search.set('sort', filters.sort)
  if (filters.page > 1) search.set('page', String(filters.page))

  const query = search.toString()
  const url = query ? `${window.location.pathname}?${query}` : window.location.pathname
  window.history.replaceState(null, '', url)
}

async function loadHealth() {
  try {
    const data = await fetchHealth()
    state.health = { status: 'ok', ok: true, version: data.version }
  } catch {
    state.health = { status: 'error', ok: false, version: '' }
  }
}

async function loadMeta() {
  try {
    state.meta = await fetchMeta()
  } catch (error) {
    console.error('[meta]', error)
  }
}

async function loadNotes() {
  state.list.loading = true
  state.list.error = ''
  try {
    const data = await fetchNotes(state.filters)
    state.list.items = data.items || []
    state.list.total = data.total || 0
    state.filters.page = data.page || 1
    state.filters.pageSize = data.pageSize || DEFAULT_PAGE_SIZE
    writeFiltersToUrl()
    if (data.generatedAt) state.meta.generatedAt = data.generatedAt
  } catch (error) {
    state.list.items = []
    state.list.total = 0
    state.list.error = error.message
  } finally {
    state.list.loading = false
  }
}

function setFilters(patch) {
  const queryChanged = Object.prototype.hasOwnProperty.call(patch, 'q')
  Object.assign(state.filters, patch)
  if (!Object.prototype.hasOwnProperty.call(patch, 'page')) {
    state.filters.page = 1
  }
  writeFiltersToUrl()

  if (queryChanged) {
    window.clearTimeout(searchTimer)
    searchTimer = window.setTimeout(loadNotes, 300)
  } else {
    loadNotes()
  }
}

async function selectNote(path) {
  if (!path) return
  state.selection.path = path
  state.selection.loading = true
  try {
    const detail = await fetchNoteDetail(path)
    if (state.selection.path === path) state.selection.detail = detail
  } catch (error) {
    if (state.selection.path === path) {
      state.selection.detail = null
      ElMessage.error(error.message)
    }
  } finally {
    state.selection.loading = false
  }
}

async function saveNoteContent(path, content) {
  state.selection.saving = true
  try {
    const detail = await saveNote(path, content)
    if (state.selection.path === path) state.selection.detail = detail
    await Promise.all([loadMeta(), loadNotes()])
    return detail
  } finally {
    state.selection.saving = false
  }
}

async function rebuild() {
  if (state.rebuilding) return
  state.rebuilding = true
  try {
    const result = await rebuildIndex()
    await Promise.all([loadMeta(), loadNotes()])
    if (state.selection.path) await selectNote(state.selection.path)
    ElMessage.success(
      `重建完成：${result.noteCount} 篇，耗时 ${result.elapsedMs}ms${
        result.readmeUpdated ? '，README 已更新' : ''
      }`
    )
  } catch (error) {
    ElMessage.error(`重建失败：${error.message}`)
  } finally {
    state.rebuilding = false
  }
}

async function init() {
  if (initialized) return
  initialized = true
  state.filters = readFiltersFromUrl()
  writeFiltersToUrl()
  await Promise.all([loadHealth(), loadMeta(), loadNotes()])
}

export const notesStore = {
  state,
  init,
  setFilters,
  selectNote,
  saveNoteContent,
  rebuild,
  loadHealth
}
