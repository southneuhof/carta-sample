<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { visibleNavigation, type VisibleNavigationRoute } from '@/manifest'
import { allowsPermission } from '@/framework/identity'
import { Icon } from '@southneuhof/loom'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'

type PaletteRoute = VisibleNavigationRoute & { moduleTitle: string; searchText: string }

const router = useRouter()
const open = ref(false)
const query = ref('')
const selectedIndex = ref(0)

const routes = computed<PaletteRoute[]>(() =>
  visibleNavigation(allowsPermission).flatMap((module) =>
    module.routes.map((entry) => {
      const code = router.resolve(entry.to).path.split('/').filter(Boolean).at(-1) ?? entry.name
      return { ...entry, moduleTitle: module.title, searchText: `${entry.title} ${module.title} ${code}`.toLocaleLowerCase() }
    })
  )
)

const filteredRoutes = computed(() => {
  const value = query.value.trim().toLocaleLowerCase()
  return value ? routes.value.filter((entry) => entry.searchText.includes(value)) : routes.value
})

const selectedRoute = computed(() => filteredRoutes.value[selectedIndex.value])
const optionId = (entry: PaletteRoute) => `command-palette-option-${entry.name}`

function setSelectedIndex(index: number) {
  const last = filteredRoutes.value.length - 1
  selectedIndex.value = last < 0 ? 0 : Math.min(Math.max(index, 0), last)
  void nextTick(() => {
    if (selectedRoute.value) document.getElementById(optionId(selectedRoute.value))?.scrollIntoView?.({ block: 'nearest' })
  })
}

function selectRoute(entry: PaletteRoute) {
  open.value = false
  void router.push(entry.to)
}

function onInputKeydown(event: KeyboardEvent) {
  const moves: Record<string, number> = { ArrowDown: selectedIndex.value + 1, ArrowUp: selectedIndex.value - 1, Home: 0, End: filteredRoutes.value.length - 1 }
  if (event.key in moves) {
    event.preventDefault()
    setSelectedIndex(moves[event.key])
  } else if (event.key === 'Enter' && selectedRoute.value) {
    event.preventDefault()
    selectRoute(selectedRoute.value)
  }
}

function onGlobalKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    open.value = !open.value
  }
}

watch(open, () => {
  query.value = ''
  selectedIndex.value = 0
})
watch(filteredRoutes, () => setSelectedIndex(selectedIndex.value))
onMounted(() => document.addEventListener('keydown', onGlobalKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onGlobalKeydown))
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child>
      <IconButton data-command-palette-trigger type="button" variant="standard" ariaLabel="Open navigation">
        <Icon name="search" size="lg" />
      </IconButton>
    </DialogTrigger>
    <DialogContent class="max-w-2xl p-0">
      <DialogTitle class="sr-only">Navigate to a page</DialogTitle>
      <DialogDescription class="sr-only">Search the pages available in the navigation menu.</DialogDescription>
      <div class="flex items-center gap-3 border-b border-outline-variant px-4">
        <Icon name="search" size="lg" class="shrink-0 text-primary" />
        <input
          v-model="query"
          v-bind="{ 'data-command-palette-input': true }"
          type="search"
          autocomplete="off"
          placeholder="Search navigation..."
          aria-label="Search navigation"
          aria-controls="command-palette-list"
          :aria-activedescendant="selectedRoute ? optionId(selectedRoute) : undefined"
          class="min-h-14 min-w-0 flex-1 bg-transparent text-base text-on-surface outline-hidden placeholder:text-on-surface-variant"
          @keydown="onInputKeydown"
        />
        <kbd class="hidden shrink-0 rounded-md bg-surface-container-highest px-2 py-1 text-xs font-medium text-on-surface-variant sm:inline">Esc</kbd>
      </div>
      <div
        v-if="filteredRoutes.length"
        id="command-palette-list"
        role="listbox"
        aria-label="Navigation pages"
        class="max-h-[min(28rem,calc(100vh-12rem))] overflow-y-auto p-1"
        data-slot="menu-viewport"
      >
        <template v-for="(entry, index) in filteredRoutes" :key="entry.name">
          <p v-if="index === 0 || filteredRoutes[index - 1]?.moduleTitle !== entry.moduleTitle" data-slot="menu-label">{{ entry.moduleTitle }}</p>
          <button
            :id="optionId(entry)"
            type="button"
            role="option"
            :aria-label="`${entry.title} — ${entry.moduleTitle}`"
            :aria-selected="selectedIndex === index"
            :data-highlighted="selectedIndex === index ? '' : undefined"
            class="text-left"
            data-slot="menu-item"
            @click="selectRoute(entry)"
            @mouseenter="setSelectedIndex(index)"
          >
            <span data-slot="menu-icon"><Icon :name="entry.icon" size="xl" /></span>
            <span class="min-w-0 flex-1 truncate">{{ entry.title }}</span>
            <span class="max-w-[35%] truncate text-xs text-on-surface-variant">{{ entry.moduleTitle }}</span>
          </button>
        </template>
      </div>
      <div v-else class="flex min-h-32 items-center justify-center px-6 text-center text-sm text-on-surface-variant">No navigation results</div>
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-outline-variant px-4 py-3 text-xs text-on-surface-variant">
        <span>Navigate to a page</span>
        <span class="flex flex-wrap items-center gap-2">
          <span
            ><kbd class="rounded-md bg-surface-container-highest px-1.5 py-0.5 font-medium">↑</kbd
            ><kbd class="ml-1 rounded-md bg-surface-container-highest px-1.5 py-0.5 font-medium">↓</kbd> Select</span
          >
          <span><kbd class="rounded-md bg-surface-container-highest px-1.5 py-0.5 font-medium">Enter</kbd> Open</span>
          <span><kbd class="rounded-md bg-surface-container-highest px-1.5 py-0.5 font-medium">Esc</kbd> Close</span>
        </span>
      </div>
    </DialogContent>
  </Dialog>
</template>
