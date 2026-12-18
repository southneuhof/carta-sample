<script setup lang="ts">
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import Sidebar from '@/components/navigations/sidebar/rail/Sidebar.vue'
import AppRouterView from '@/components/routing/AppRouterView.vue'
import GlobalToolbar from '@/components/navigations/GlobalToolbar.vue'
import Wordmark from '@/assets/corporate/common/Wordmark.vue'

const MobileNavigation = defineAsyncComponent({
  loader: () => import('@/components/navigations/MobileNavigation.vue'),
  suspensible: false,
})
const query = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1024px)') : undefined
const wide = ref(query ? query.matches : true)
function onMediaChange(event: MediaQueryListEvent) {
  wide.value = event.matches
}
onMounted(() => query?.addEventListener('change', onMediaChange))
onBeforeUnmount(() => query?.removeEventListener('change', onMediaChange))
</script>

<template>
  <div
    class="authenticated-shell relative grid h-[var(--app-content-height)] w-full grid-cols-1 grid-rows-[minmax(0,1fr)] bg-surface-container-low text-on-surface lg:grid-cols-[17rem_minmax(0,1fr)] lg:grid-rows-[var(--app-toolbar-height)_minmax(0,1fr)]"
    style="--app-toolbar-height: 3.5rem"
  >
    <div class="relative z-[2] hidden h-full items-center overflow-hidden px-5 lg:col-start-1 lg:row-start-1 lg:flex">
      <Wordmark class="text-[1.75rem]" />
    </div>
    <GlobalToolbar class="lg:col-start-2 lg:row-start-1" />
    <Sidebar class="lg:col-start-1 lg:row-start-1 lg:row-end-3" />
    <MobileNavigation v-if="!wide" />
    <div class="col-start-1 row-start-1 min-h-0 min-w-0 max-h-full overflow-x-hidden overflow-y-auto bg-surface-container-lowest lg:contents">
      <main
        tabindex="-1"
        class="isolate min-h-0 min-w-0 bg-surface-container-lowest px-4 pt-4 sm:px-6 sm:pt-6 lg:absolute lg:bottom-4 lg:col-end-3 lg:col-start-1 lg:left-[17rem] lg:right-4 lg:row-end-3 lg:row-start-1 lg:top-[var(--app-toolbar-height)] lg:flex lg:flex-col lg:gap-2 lg:overflow-x-hidden lg:overflow-y-auto lg:rounded-2xl lg:border lg:border-outline-variant lg:p-8 lg:shadow-[0_18px_50px_-24px_color-mix(in_srgb,var(--md-sys-color-shadow)_42%,transparent)]"
      >
        <AppRouterView>
          <template #after>
            <div aria-hidden="true" class="h-[var(--mobile-navigation-clearance)] shrink-0 lg:hidden" />
          </template>
        </AppRouterView>
      </main>
    </div>
  </div>
</template>
