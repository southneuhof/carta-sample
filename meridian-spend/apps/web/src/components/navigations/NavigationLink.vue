<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import { Icon } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import type { VisibleNavigationRoute } from '@/manifest'

defineOptions({ inheritAttrs: false })
defineProps<{ entry: VisibleNavigationRoute; active: boolean; mobile?: boolean }>()
const emit = defineEmits<{ activate: [] }>()
const route = useRoute()
</script>

<template>
  <RouterLink v-slot="{ href, navigate }" :to="entry.to" custom>
    <Button
      :href="href"
      :variant="active ? 'tonal' : 'text'"
      :size="mobile ? 'md' : undefined"
      v-bind="{ ...$attrs, 'aria-current': active ? (route.name === entry.name ? 'page' : 'location') : undefined }"
      class="justify-start"
      @click="
        (event) => {
          void navigate(event)
          emit('activate')
        }
      "
    >
      <template #leading><Icon :name="entry.icon" /></template>
      <span class="min-w-0 truncate" :class="{ 'flex-1 text-left': mobile }">{{ entry.title }}</span>
      <template v-if="mobile && active" #trailing><Icon name="check" /></template>
    </Button>
  </RouterLink>
</template>
