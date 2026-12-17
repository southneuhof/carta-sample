<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { api } from '@/framework/api'
import { errorMessage } from '@/utils/error-message'
import { useColorPreference } from '@/stores/colorpreference'
import { clearIdentity, identity } from '@/framework/identity'
import { Icon } from '@southneuhof/loom'
import { Button, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@southneuhof/loom-m3-vue'

const profileData = computed(() => identity.value?.user)
const signingOut = ref(false)
const router = useRouter()
const colorPreference = useColorPreference()

async function signOut() {
  if (signingOut.value) return
  signingOut.value = true
  try {
    await api.call('POST', '/api/auth/sign-out')
    clearIdentity()
    await router.replace({ name: 'auth-login' })
  } catch (error) {
    toast.error(errorMessage(error, 'Sign-out failed.'))
  } finally {
    signingOut.value = false
  }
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
      <MenuItem @select="colorPreference.toggle()">
        Theme
        <template #leading><Icon :name="colorPreference.value === 'dark' ? 'sun' : 'moon'" /></template>
      </MenuItem>
      <MenuItem :disabled="signingOut" class="text-error" @select="signOut">
        <template #leading><Icon name="logout-box" /></template>
        {{ signingOut ? 'Signing out…' : 'Sign out' }}
      </MenuItem>
    </MenuContent>
  </Menu>
</template>
