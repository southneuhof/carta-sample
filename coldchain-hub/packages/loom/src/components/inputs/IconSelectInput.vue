<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMediaQuery, useVirtualList } from '@vueuse/core'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import SearchBox from './SearchBox.vue'
import { commonProps, type TouchValidationEvents } from './commonprops'

const ROW_HEIGHT = 44
const iconPattern = /\.((?:ri-[a-z0-9-]+-(?:line|fill)))::before\b/gi
const props = defineProps(commonProps)
const emit = defineEmits<TouchValidationEvents>()
const modelValue = defineModel<string>()
const query = ref(''), allIcons = ref<string[]>([])

function collectIcons(rule: CSSRule, out: Set<string>) {
  const selector = (rule as CSSStyleRule).selectorText
  if (typeof selector === 'string') for (const m of selector.matchAll(iconPattern)) out.add(m[1])
  const nested = (rule as CSSGroupingRule).cssRules
  if (nested) for (const child of Array.from(nested)) collectIcons(child, out)
}
function openPicker() {
  if (props.disabled || allIcons.value.length) return
  const icons = new Set<string>()
  for (const sheet of Array.from(document.styleSheets)) try { for (const rule of Array.from(sheet.cssRules)) collectIcons(rule, icons) } catch {}
  allIcons.value = Array.from(icons).sort((a, b) => a.localeCompare(b))
}

const selectedClass = computed(() => { const t = modelValue.value?.trim() ?? ''; return /^ri-[a-z0-9-]+-(line|fill)$/.test(t) ? t : '' })
const filteredIcons = computed(() => { const t = query.value.trim().toLowerCase(); return t ? allIcons.value.filter((i) => i.toLowerCase().includes(t)) : allIcons.value })
const widePicker = useMediaQuery('(min-width: 640px)')
const columns = computed(() => widePicker.value ? 12 : 5)
const iconRows = computed(() => Array.from({ length: Math.ceil(filteredIcons.value.length / columns.value) }, (_, i) => filteredIcons.value.slice(i * columns.value, (i + 1) * columns.value)))
const { list: virtualRows, containerProps, wrapperProps } = useVirtualList(iconRows, { itemHeight: ROW_HEIGHT, overscan: 8 })
const pickIcon = (iconClass: string) => { modelValue.value = iconClass; emit('validation:touch') }
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <Dialog>
      <DialogTrigger as-child>
        <Button v-bind="controlBindings" type="button" variant="tonal" class="w-fit min-w-0 max-w-full" @click="openPicker">
          <template v-if="selectedClass" #leading><i :class="selectedClass" class="text-lg" /></template>
          <span class="truncate">{{ selectedClass || 'Select icon' }}</span>
        </Button>
      </DialogTrigger>
      <DialogContent v-if="!disabled" show-close class="w-[calc(100%-1.5rem)] min-w-0 max-w-6xl max-h-[95vh]">
        <DialogHeader class="flex-row items-center gap-2 border-b border-outline-variant pb-4 sm:gap-3">
          <DialogTitle class="sr-only">Select icon</DialogTitle>
          <DialogDescription class="sr-only">Search for an icon or choose one from the list.</DialogDescription>
          <SearchBox v-model="query" :debounced="false" placeholder="Search icons..." class="min-w-0 flex-1" />
          <Button type="button" variant="outlined" :disabled="disabled || !selectedClass" @click="pickIcon('')">Clear</Button>
        </DialogHeader>
        <div v-if="!filteredIcons.length" class="flex h-full items-center justify-center text-sm text-muted">No icons found.</div>
        <div v-else v-bind="containerProps" class="h-[60vh] overflow-y-auto">
          <div v-bind="wrapperProps">
            <div v-for="row in virtualRows" :key="row.index" class="grid justify-items-center gap-1"
              :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, height: `${ROW_HEIGHT}px` }">
              <IconButton v-for="iconClass in row.data" :key="iconClass" :variant="selectedClass === iconClass ? 'outlined' : 'standard'"
                type="button" :ariaLabel="iconClass" v-bind="{ title: iconClass }" @click="pickIcon(iconClass)">
                <i :class="iconClass" class="text-xl" />
              </IconButton>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </BaseInput>
</template>
