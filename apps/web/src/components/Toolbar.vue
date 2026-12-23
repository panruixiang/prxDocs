<script setup>
import { computed } from 'vue'
import { notesStore } from '../composables/useNotes.js'

const { state } = notesStore

const tagOptions = computed(() => state.meta.tags || [])

const statusOptions = [
  { value: 'all', label: '全部状态' },
  { value: 'inbox', label: '待整理' },
  { value: 'draft', label: '在写' },
  { value: 'evergreen', label: '已沉淀' }
]

const sortOptions = [
  { value: 'date_desc', label: '日期新→旧' },
  { value: 'date_asc', label: '日期旧→新' },
  { value: 'updated_desc', label: '最近更新' }
]

function onSearch(value) {
  notesStore.setFilters({ q: value })
}

function onTags(value) {
  notesStore.setFilters({ tags: value })
}

function onStatus(value) {
  notesStore.setFilters({ status: value })
}

function onSort(value) {
  notesStore.setFilters({ sort: value })
}
</script>

<template>
  <div class="toolbar">
    <el-input
      class="search-input"
      :model-value="state.filters.q"
      placeholder="搜索标题、标签、正文"
      clearable
      @input="onSearch"
      @clear="onSearch('')"
    />

    <div class="filter-row">
      <el-select
        class="filter filter-tags"
        :model-value="state.filters.tags"
        multiple
        collapse-tags
        collapse-tags-tooltip
        placeholder="标签"
        @change="onTags"
      >
        <el-option
          v-for="tag in tagOptions"
          :key="tag.name"
          :label="`${tag.name} (${tag.count})`"
          :value="tag.name"
        />
      </el-select>

      <el-select
        class="filter filter-status"
        :model-value="state.filters.status"
        @change="onStatus"
      >
        <el-option
          v-for="option in statusOptions"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>

      <el-select class="filter filter-sort" :model-value="state.filters.sort" @change="onSort">
        <el-option
          v-for="option in sortOptions"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>
    </div>
  </div>
</template>
