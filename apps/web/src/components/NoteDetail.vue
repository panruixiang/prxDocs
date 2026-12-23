<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { notesStore } from '../composables/useNotes.js'
import { renderMarkdown } from '../markdown.js'
import { statusClass, statusLabel } from '../utils/display.js'

const { state } = notesStore

const scroller = ref(null)
const editor = ref(null)
const editing = ref(false)
const draft = ref('')

const detail = computed(() => state.selection.detail)
const saving = computed(() => state.selection.saving)
const renderedHtml = computed(() =>
  detail.value ? renderMarkdown(detail.value.content, detail.value.id) : ''
)

function scrollToTop() {
  if (scroller.value) scroller.value.scrollTop = 0
}

function startEdit() {
  if (!detail.value) return
  draft.value = detail.value.content
  editing.value = true
  nextTick(() => editor.value?.focus())
}

function cancelEdit() {
  editing.value = false
  draft.value = ''
}

async function saveEdit() {
  if (!detail.value || saving.value) return
  try {
    await notesStore.saveNoteContent(detail.value.id, draft.value)
    editing.value = false
    ElMessage.success('已保存')
  } catch (error) {
    ElMessage.error(`保存失败：${error.message}`)
  }
}

function onEditorKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    saveEdit()
  }
}

watch(
  () => detail.value?.id,
  async () => {
    editing.value = false
    await nextTick()
    scrollToTop()
  }
)

watch(
  () => state.selection.loading,
  async (loading) => {
    if (!loading) return
    await nextTick()
    scrollToTop()
  }
)
</script>

<template>
  <section ref="scroller" class="detail-pane">
    <div v-if="state.selection.loading && !detail" class="detail-placeholder">
      <p>正在加载笔记…</p>
    </div>

    <div v-else-if="!detail" class="detail-placeholder">
      <div class="placeholder-mark">MD</div>
      <p class="placeholder-title">从左侧列表选择一篇笔记开始阅读</p>
      <p class="placeholder-hint">支持关键词搜索、标签与状态筛选，右侧会显示 Markdown 原文渲染结果。</p>
    </div>

    <article v-else class="detail-content">
      <header class="detail-head">
        <div class="detail-head-top">
          <h1 class="detail-title">{{ detail.title }}</h1>
          <div class="detail-actions">
            <el-button v-if="!editing" size="small" @click="startEdit">编辑</el-button>
            <template v-else>
              <el-button size="small" :disabled="saving" @click="cancelEdit">取消</el-button>
              <el-button size="small" type="primary" :loading="saving" @click="saveEdit">
                保存
              </el-button>
            </template>
          </div>
        </div>
        <div class="detail-meta">
          <span class="detail-date">{{ detail.date }}</span>
          <span class="status-badge" :class="statusClass(detail.status)">
            {{ statusLabel(detail.status) }}
          </span>
          <span v-for="tag in detail.tags" :key="tag" class="detail-tag">{{ tag }}</span>
        </div>
        <a
          v-if="detail.source"
          class="detail-source"
          :href="detail.source"
          target="_blank"
          rel="noopener noreferrer"
        >
          查看原文 ↗
        </a>
      </header>

      <div v-if="editing" class="editor">
        <textarea
          ref="editor"
          v-model="draft"
          class="note-editor"
          spellcheck="false"
          @keydown="onEditorKeydown"
        ></textarea>
        <p class="editor-hint">直接编辑 Markdown 源码（含 frontmatter），Ctrl / Cmd + S 保存</p>
      </div>

      <div v-else class="markdown-body" v-html="renderedHtml"></div>
    </article>
  </section>
</template>
