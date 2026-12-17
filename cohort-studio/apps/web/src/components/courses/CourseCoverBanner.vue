<script setup lang="ts">
import { computed } from 'vue'

export type CoverTone = 'plum' | 'terracotta' | 'sage' | 'indigo' | 'amber'

const props = withDefaults(
  defineProps<{
    tone: CoverTone
    code?: string
    categoryLabel?: string
    compact?: boolean
  }>(),
  {
    code: '',
    categoryLabel: '',
    compact: false,
  }
)

const palette = computed(() => {
  switch (props.tone) {
    case 'plum':
      return { bg: '#4E2A5C', mid: '#78468B', accent: '#E2B8F0', ink: '#FAF2FD' }
    case 'terracotta':
      return { bg: '#7A3524', mid: '#AF523B', accent: '#F7C2AF', ink: '#FFF4F0' }
    case 'sage':
      return { bg: '#274E42', mid: '#3F7665', accent: '#B4DFCE', ink: '#F0FAF6' }
    case 'amber':
      return { bg: '#6C4716', mid: '#A36F24', accent: '#F7D89C', ink: '#FFF9EC' }
    default:
      return { bg: '#2B3A67', mid: '#485E9C', accent: '#C4D3FF', ink: '#F3F6FF' }
  }
})
</script>

<template>
  <div class="relative w-full overflow-hidden select-none" :class="compact ? 'h-24' : 'h-32'" :style="{ backgroundColor: palette.bg, color: palette.ink }">
    <svg class="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 360 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <circle cx="304" cy="24" r="88" :fill="palette.mid" fill-opacity="0.72" />
      <circle cx="332" cy="116" r="56" :fill="palette.accent" fill-opacity="0.22" />
      <path d="M0 116 L136 52 L224 140 L0 140 Z" :fill="palette.mid" fill-opacity="0.45" />
      <rect x="24" y="20" width="44" height="6" rx="3" :fill="palette.accent" fill-opacity="0.55" />
    </svg>
    <div class="relative flex h-full flex-col justify-between p-4">
      <div class="flex items-center justify-between gap-2 text-xs font-medium tracking-wide uppercase opacity-90">
        <span class="tabular-nums">{{ code }}</span>
        <span>{{ categoryLabel }}</span>
      </div>
    </div>
  </div>
</template>
