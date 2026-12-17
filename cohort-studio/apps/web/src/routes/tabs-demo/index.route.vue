<script setup lang="ts">
import { ref } from 'vue'
import { Icon, ViewTabs, type ViewTabsItem } from '@southneuhof/loom'
import { Card, IconButton } from '@southneuhof/loom-m3-vue'
import { useColorPreference } from '@/stores/colorpreference'

const colorPreference = useColorPreference()

const primaryTab = ref('overview')
const primaryItems: readonly ViewTabsItem[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'members', label: 'Members' },
  { value: 'activity', label: 'Activity' },
  { value: 'billing', label: 'Billing', disabled: true },
]

const panelCopy: Record<string, string> = {
  overview: 'Primary filled head with drag-to-switch, pointer ripple, and arrow-key navigation.',
  members: 'Active tab uses --md-sys-color-primary fill and --md-sys-color-on-primary ink without head shadows.',
  activity: 'Press and drag across tabs to scrub the pill head smoothly across segments.',
}

const tonalTab = ref('all')
const tonalItems: readonly ViewTabsItem[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
]

const compactTab = ref('table')
const compactItems: readonly ViewTabsItem[] = [
  { value: 'table', label: 'Table', icon: 'table' },
  { value: 'cards', label: 'Cards', icon: 'layout-grid' },
  { value: 'board', label: 'Board', icon: 'dashboard' },
]

const verticalFilledTab = ref('general')
const verticalTonalTab = ref('security')
const verticalItems: readonly ViewTabsItem[] = [
  { value: 'general', label: 'General', icon: 'settings-3' },
  { value: 'security', label: 'Security', icon: 'shield-keyhole' },
  { value: 'notifications', label: 'Notifications', icon: 'notification-3' },
  { value: 'archive', label: 'Archive', icon: 'archive', disabled: true },
]

const overflowTab = ref('jan')
const overflowItems: readonly ViewTabsItem[] = [
  { value: 'jan', label: 'January' },
  { value: 'feb', label: 'February' },
  { value: 'mar', label: 'March' },
  { value: 'apr', label: 'April' },
  { value: 'may', label: 'May' },
  { value: 'jun', label: 'June' },
  { value: 'jul', label: 'July' },
  { value: 'aug', label: 'August' },
]
</script>

<template>
  <main class="min-h-screen bg-surface text-on-surface">
    <div class="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-8">
      <header class="flex items-center justify-between gap-4">
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight">Tabs</h1>
          <p class="text-sm text-on-surface-variant">Interactive preview of Loom ViewTabs and TabStrip states.</p>
        </div>
        <IconButton variant="standard" :ariaLabel="colorPreference.value === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'" @click="colorPreference.toggle()">
          <Icon :name="colorPreference.value === 'dark' ? 'sun' : 'moon'" />
        </IconButton>
      </header>

      <Card variant="outlined" class="bg-surface-container p-4 gap-4">
        <h2 class="text-sm font-medium text-on-surface-variant">Primary filled (default, with disabled tab and panel)</h2>
        <ViewTabs v-model="primaryTab" label="Primary tabs" :items="primaryItems">
          <template #panel="{ item }">
            <Card variant="filled" class="mt-3 bg-surface-container-high p-4 gap-1">
              <div class="text-sm font-medium">{{ item.label }}</div>
              <p class="text-sm text-on-surface-variant">{{ panelCopy[item.value] }}</p>
            </Card>
          </template>
        </ViewTabs>
      </Card>

      <div class="grid gap-4 md:grid-cols-2">
        <Card variant="outlined" class="bg-surface-container p-4 gap-4">
          <h2 class="text-sm font-medium text-on-surface-variant">Tonal variant</h2>
          <ViewTabs v-model="tonalTab" label="Tonal tabs" variant="tonal" :items="tonalItems" />
        </Card>

        <Card variant="outlined" class="bg-surface-container p-4 gap-4">
          <h2 class="text-sm font-medium text-on-surface-variant">Compact with icons</h2>
          <ViewTabs v-model="compactTab" label="View switch" compact :items="compactItems" />
        </Card>
      </div>

      <Card variant="outlined" class="bg-surface-container p-4 gap-4">
        <h2 class="text-sm font-medium text-on-surface-variant">Vertical orientation</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="flex flex-col gap-2">
            <span class="text-xs text-on-surface-variant">Primary filled</span>
            <ViewTabs v-model="verticalFilledTab" label="Vertical primary tabs" orientation="vertical" :items="verticalItems" />
          </div>
          <div class="flex flex-col gap-2">
            <span class="text-xs text-on-surface-variant">Tonal</span>
            <ViewTabs v-model="verticalTonalTab" label="Vertical tonal tabs" variant="tonal" orientation="vertical" :items="verticalItems" />
          </div>
        </div>
      </Card>

      <Card variant="outlined" class="bg-surface-container p-4 gap-4">
        <h2 class="text-sm font-medium text-on-surface-variant">Overflow scroll</h2>
        <div class="max-w-md">
          <ViewTabs v-model="overflowTab" label="Month tabs" :items="overflowItems" />
        </div>
      </Card>
    </div>
  </main>
</template>
