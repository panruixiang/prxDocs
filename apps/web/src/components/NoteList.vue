<script setup>
import { computed } from 'vue'
import { notesStore } from '../composables/useNotes.js'
import { statusClass, statusLabel } from '../utils/display.js'

const { state } = notesStore

const items = computed(() => state.list.items)
const total = computed(() => state.list.total)

const emptyText = computed(() => {
  if (state.list.error) return `加载失败：${state.list.error}`
  if (state.filters.q) return `没有找到与「${state.filters.q}」相关的笔记`
  if (state.filters.tags.length || state.filters.status !== 'all') return '当前筛选条件下没有笔记'
  return '该分类下暂无笔记'
})

function buildSegments(text, ranges) {
  if (!ranges || !ranges.length) return [{ text, mark: false }]
  const segments = []
  let cursor = 0
  for (const [start, end] of ranges) {
    if (start > cursor) segments.push({ text: text.slice(cursor, start), mark: false })
    segments.push({ text: text.slice(start, end), mark: true })
    cursor = end
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), mark: false })
  return segments
}

function onPageChange(page) {
  notesStore.setFilters({ page })
}
</script>

<template>
  <div class="note-list">
    <div class="list-head">
      <span class="list-title">笔记</span>
      <span class="list-total">共 {{ total }} 篇</span>
    </div>

    <div v-loading="state.list.loading" class="list-scroll">
      <template v-if="items.length">
        <div
          v-for="item in items"
          :key="item.id"
          class="note-item"
          :class="{ active: state.selection.path === item.id }"
          role="button"
          tabindex="0"
          @click="notesStore.selectNote(item.id)"
          @keydown.enter="notesStore.selectNote(item.id)"
          @keydown.space.prevent="notesStore.selectNote(item.id)"
        >
          <div class="item-top">
            <span class="item-title" :title="item.title">{{ item.title }}</span>
            <span class="status-badge" :class="statusClass(item.status)">
              {{ statusLabel(item.status) }}
            </span>
          </div>

          <div class="item-meta">
            <span class="item-date">{{ item.date }}</span>
            <span v-for="tag in item.tags" :key="tag" class="item-tag">{{ tag }}</span>
          </div>

          <div v-for="(snippet, index) in item.snippets || []" :key="index" class="item-snippet">
            <template
              v-for="(segment, segmentIndex) in buildSegments(snippet.text, snippet.ranges)"
              :key="segmentIndex"
            >
              <mark v-if="segment.mark">{{ segment.text }}</mark>
              <span v-else>{{ segment.text }}</span>
            </template>
          </div>
        </div>
      </template>

      <div v-else-if="!state.list.loading" class="list-empty">
        <p class="empty-title">{{ emptyText }}</p>
        <p v-if="state.filters.q" class="empty-hint">试试更换关键词，或清空搜索与筛选条件</p>
        <p v-else-if="!state.list.error" class="empty-hint">换个分类看看，或把新内容放进收件箱</p>
      </div>
    </div>

    <div v-if="total > state.filters.pageSize" class="list-pager">
      <el-pagination
        size="small"
        layout="prev, pager, next"
        :current-page="state.filters.page"
        :page-size="state.filters.pageSize"
        :total="total"
        @current-change="onPageChange"
      />
    </div>
  </div>
</template>
