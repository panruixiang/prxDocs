const BASE = '/api'

async function request(url, options) {
  const response = await fetch(url, options)
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  if (!response.ok) {
    throw new Error((data && data.message) || `请求失败（${response.status}）`)
  }
  return data
}

function toQuery(params) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      if (!value.length) continue
      search.set(key, value.join(','))
      continue
    }
    search.set(key, String(value))
  }
  return search.toString()
}

export function fetchHealth() {
  return request(`${BASE}/health`)
}

export function fetchMeta() {
  return request(`${BASE}/meta`)
}

export function fetchNotes(filters) {
  const query = toQuery({
    category: filters.category && filters.category !== 'all' ? filters.category : '',
    q: filters.q,
    tags: filters.tags,
    status: filters.status && filters.status !== 'all' ? filters.status : '',
    sort: filters.sort,
    page: filters.page,
    pageSize: filters.pageSize
  })
  return request(`${BASE}/notes?${query}`)
}

export function fetchNoteDetail(path) {
  const query = toQuery({ path })
  return request(`${BASE}/notes/detail?${query}`)
}

export function saveNote(path, content) {
  return request(`${BASE}/notes`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, content })
  })
}

export function rebuildIndex() {
  return request(`${BASE}/index/rebuild`, { method: 'POST' })
}
