<script setup>
import { computed } from 'vue'
import { notesStore } from '../composables/useNotes.js'
import { formatDateTime } from '../utils/display.js'

const { state } = notesStore

const categories = computed(() => {
  if (state.meta.categories.length) return state.meta.categories
  return [{ key: 'all', name: '全部', count: 0 }]
})

const generatedText = computed(() => formatDateTime(state.meta.generatedAt))

function selectCategory(key) {
  if (state.filters.category === key) return
  notesStore.setFilters({ category: key })
}
</script>

<template>
  <aside class="sidebar">
    <div class="sidebar-head">
      <div class="brand">PRXDOCS</div>
      <div class="brand-sub">个人知识库</div>
    </div>

    <nav class="nav">
      <button
        v-for="category in categories"
        :key="category.key"
        type="button"
        class="nav-item"
        :class="{ active: state.filters.category === category.key }"
        @click="selectCategory(category.key)"
      >
        <span class="nav-name">{{ category.name }}</span>
        <span class="nav-count">{{ category.count }}</span>
      </button>
    </nav>

    <div class="sidebar-foot">
      <div class="generated">
        <span class="generated-label">索引生成时间</span>
        <span class="generated-time">{{ generatedText }}</span>
      </div>
      <el-button
        class="rebuild-btn"
        type="primary"
        :loading="state.rebuilding"
        @click="notesStore.rebuild()"
      >
        {{ state.rebuilding ? '重建中…' : '重建索引' }}
      </el-button>
    </div>
  </aside>
</template>
