<script setup lang="ts">
import { computed, ref } from 'vue'
import { useColorPreference } from '@/stores/colorpreference'
import { identity } from '@/framework/identity'
import { Icon } from '@southneuhof/loom'
import {
  Button,
  Menu,
  MenuContent,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from '@southneuhof/loom-m3-vue'
import { DEMO_ACCOUNTS, demoSwitchPersona } from './runtime'

const profileData = computed(() => identity.value?.user)
const activeEmail = computed(() => profileData.value?.email ?? 'admin@example.com')
const switching = ref(false)
const colorPreference = useColorPreference()

async function switchAccount(value: string | number) {
  const email = String(value)
  if (switching.value || !email || email === activeEmail.value) return
  switching.value = true
  try {
    await demoSwitchPersona(email)
    window.location.href = '/'
  } catch {
    switching.value = false
  }
}
function openDemos() {
  window.location.href = 'https://carta.southneuhof.tech/docs/demos/'
}
</script>

<template>
  <Menu>
    <MenuTrigger as-child>
      <Button
        variant="text"
        size="md"
        class="h-auto w-full justify-start gap-3 rounded-2xl bg-surface-container-highest p-2.5 text-left text-on-surface"
        v-bind="{ 'aria-label': 'Open account menu' }"
      >
        <span class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-container text-on-primary-container">
          <Icon name="user" size="lg" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-medium">{{ profileData?.name || 'Account' }}</span>
          <span class="block truncate text-xs text-on-surface-variant">{{ profileData?.email || '' }}</span>
        </span>
        <Icon name="arrow-up-s" size="base" class="shrink-0 text-on-surface-variant" />
      </Button>
    </MenuTrigger>
    <MenuContent side="top" :side-offset="12" align="start" match-width>
      <div class="px-3 py-2 wrap-break-word">
        <p class="font-semibold">{{ profileData?.name || 'Account' }}</p>
        <p class="text-sm text-on-surface">{{ profileData?.email || '' }}</p>
      </div>
      <MenuSeparator />
      <MenuSub>
        <MenuSubTrigger :disabled="switching">
          <template #leading><Icon name="user" /></template>
          Switch account
        </MenuSubTrigger>
        <MenuSubContent>
          <MenuRadioGroup :model-value="activeEmail" @update:model-value="switchAccount">
            <MenuRadioItem
              v-for="account in DEMO_ACCOUNTS"
              :key="account.email"
              :value="account.email"
              :disabled="switching"
            >
              <span class="flex flex-col leading-tight">
                <span>{{ account.name }}</span>
                <span class="text-xs text-on-surface-variant">{{ account.role }}</span>
              </span>
            </MenuRadioItem>
          </MenuRadioGroup>
        </MenuSubContent>
      </MenuSub>
      <MenuItem @select="colorPreference.toggle()">
        Theme
        <template #leading><Icon :name="colorPreference.value === 'dark' ? 'sun' : 'moon'" /></template>
      </MenuItem>
      <MenuSeparator />
      <MenuItem @select="openDemos">
        See other demos
        <template #leading><Icon name="external-link" /></template>
      </MenuItem>
    </MenuContent>
  </Menu>
</template>
