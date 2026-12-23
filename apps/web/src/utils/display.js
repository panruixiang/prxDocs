export const STATUS_META = {
  inbox: { label: '待整理', className: 'status-inbox' },
  draft: { label: '在写', className: 'status-draft' },
  evergreen: { label: '已沉淀', className: 'status-evergreen' }
}

export function statusLabel(status) {
  return STATUS_META[status]?.label || status || '未知'
}

export function statusClass(status) {
  return STATUS_META[status]?.className || 'status-default'
}

export function formatDateTime(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`
}
