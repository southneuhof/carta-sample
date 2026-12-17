<script setup lang="ts">
import { ref } from 'vue'
import { DEMO_ACCOUNTS, demoReset, demoSignIn } from './runtime'
import { closeDb } from './shims/db'

const expanded = ref(false)
const busy = ref(false)
const statusText = ref('')

async function switchAccount(email: string) {
  if (busy.value) return
  busy.value = true
  statusText.value = `Signing in as ${email}...`
  try {
    await demoSignIn(email)
    await closeDb()
    window.location.href = '/'
  } catch (error) {
    statusText.value = error instanceof Error ? error.message : 'Sign-in failed.'
    busy.value = false
  }
}

async function resetAll() {
  if (busy.value) return
  busy.value = true
  statusText.value = 'Resetting browser database...'
  try {
    await demoReset()
    window.location.href = '/'
  } catch (error) {
    statusText.value = error instanceof Error ? error.message : 'Reset failed.'
    busy.value = false
  }
}
</script>

<template>
  <div class="fixed bottom-4 right-4 z-[9999] flex flex-col items-end gap-2 font-sans text-xs">
    <div
      v-if="expanded"
      class="w-72 rounded-2xl border border-black/15 bg-white/95 p-3.5 text-neutral-900 shadow-xl backdrop-blur dark:border-white/15 dark:bg-neutral-900/95 dark:text-neutral-100"
    >
      <div class="mb-2 flex items-center justify-between">
        <span class="font-semibold">ColdChain Hub Demo</span>
        <button
          type="button"
          class="rounded-md px-1.5 py-0.5 text-neutral-500 hover:bg-black/5 hover:text-neutral-900 dark:hover:bg-white/10 dark:hover:text-white"
          @click="expanded = false"
        >
          Close
        </button>
      </div>
      <p class="mb-3 text-[11px] leading-relaxed text-neutral-600 dark:text-neutral-400">
        Running real PostgreSQL in your browser via PGlite. All changes stay local to this tab.
      </p>
      <div class="mb-2 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">Switch persona</div>
      <div class="mb-3 grid grid-cols-2 gap-1.5">
        <button
          v-for="account in DEMO_ACCOUNTS"
          :key="account.email"
          type="button"
          :disabled="busy"
          class="rounded-lg border border-black/10 px-2 py-1.5 text-left transition hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/10"
          @click="switchAccount(account.email)"
        >
          <div class="font-medium">{{ account.label }}</div>
          <div class="truncate text-[10px] text-neutral-500 dark:text-neutral-400">{{ account.role }}</div>
        </button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 border-t border-black/10 pt-2.5 dark:border-white/10">
        <a
          href="/report-alarm"
          class="rounded-lg border border-black/10 px-2.5 py-1.5 font-medium hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
        >
          Public alarm form
        </a>
        <button
          type="button"
          :disabled="busy"
          class="rounded-lg bg-[#36103f] px-2.5 py-1.5 font-medium text-white hover:opacity-90 disabled:opacity-50"
          @click="resetAll"
        >
          Reset demo
        </button>
        <a
          href="https://carta.southneuhof.tech/docs/demos/"
          class="ml-auto text-[11px] text-neutral-600 underline hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
        >
          Carta docs
        </a>
      </div>
      <div v-if="statusText" class="mt-2 text-[11px] text-neutral-600 dark:text-neutral-300">{{ statusText }}</div>
    </div>
    <button
      type="button"
      class="flex items-center gap-2 rounded-full bg-[#36103f] px-3.5 py-2 font-medium text-white shadow-lg transition hover:opacity-90"
      @click="expanded = !expanded"
    >
      <span class="size-2 rounded-full bg-emerald-400" aria-hidden="true" />
      <span>Demo controls</span>
    </button>
  </div>
</template>
