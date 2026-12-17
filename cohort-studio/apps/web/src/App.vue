<script setup lang="ts">
import { RouterView, useRouter } from 'vue-router'
import { computed, onErrorCaptured, ref, watch } from 'vue'
import { Toaster } from 'vue-sonner'
import { Button } from '@southneuhof/loom-m3-vue'
import { Icon, LoadingState, type createPageReadiness } from '@southneuhof/loom'
import { useColorPreference } from './stores/colorpreference'
import { errorMessage } from './utils/error-message'
import { identityError, identityStatus } from './framework/identity'

const { readiness } = defineProps<{ readiness: ReturnType<typeof createPageReadiness> }>()

const error = ref<Error | null>(null)
const identityFailed = computed(() => identityStatus.value === 'failed')
const displayedError = computed(() => errorMessage(error.value ?? identityError.value, 'Please reload the page and try again.'))
const router = useRouter()

watch(
  identityFailed,
  (failed) => {
    if (failed) readiness.fail()
  },
  { immediate: true }
)

function goBack() {
  const stop = router.afterEach((_to, _from, failure) => {
    stop()
    if (!failure) error.value = null
  })
  router.back()
}

function reloadPage() {
  window.location.reload()
}

onErrorCaptured((err, instance, info) => {
  console.error('App error:', err, instance, info)
  error.value = err
  readiness.fail(err)
  return false
})
</script>

<template>
  <div class="text-black-text transition-colors">
    <Toaster position="bottom-center" richColors :theme="useColorPreference().value" />
    <div class="min-h-[var(--app-content-height)] w-full">
      <main v-if="error || identityFailed" class="flex min-h-[var(--app-content-height)] w-full items-center justify-center bg-background p-8 text-on-surface">
        <div class="flex flex-col items-center gap-4 text-center" role="alert" aria-live="assertive">
          <h1 class="text-3xl font-semibold">Something went wrong.</h1>
          <p class="max-w-2xl break-words text-muted">{{ displayedError }}</p>
          <div class="flex flex-row items-center gap-2">
            <Button type="button" @click="goBack" variant="text">
              Go Back
              <template #leading><Icon name="arrow-left" class="ml-2" /></template>
            </Button>
            <Button type="button" @click="reloadPage">
              Reload
              <template #leading><Icon name="refresh" class="ml-2" /></template>
            </Button>
          </div>
        </div>
      </main>
      <Suspense v-else :timeout="0">
        <RouterView />
        <template #fallback>
          <LoadingState class="min-h-[var(--app-content-height)]" />
        </template>
      </Suspense>
    </div>
  </div>
</template>
