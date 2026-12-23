<script setup>
import { computed, onMounted } from 'vue'
import SideBar from './components/SideBar.vue'
import Toolbar from './components/Toolbar.vue'
import NoteList from './components/NoteList.vue'
import NoteDetail from './components/NoteDetail.vue'
import { notesStore } from './composables/useNotes.js'

const { state } = notesStore

onMounted(() => notesStore.init())

const healthText = computed(() => {
  if (state.health.status === 'checking') return '后端连接中…'
  return state.health.ok ? `后端已连通 · v${state.health.version}` : '后端未连通'
})
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div class="app-title">知识库后台</div>
      <div class="health" :class="state.health.status">
        <span class="health-dot"></span>
        <span>{{ healthText }}</span>
      </div>
    </header>

    <div class="app-body">
      <SideBar />
      <section class="list-column">
        <Toolbar />
        <NoteList />
      </section>
      <NoteDetail />
    </div>
  </div>
</template>
