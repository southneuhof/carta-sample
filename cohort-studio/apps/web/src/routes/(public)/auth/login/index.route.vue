<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { clearIdentity, refreshIdentity } from '@/framework/identity'
import Logo from '@/assets/corporate/common/Logo.vue'
import { resolvePostLoginRoute } from '@/router/navigation'
import { consumePostLoginRedirect } from '@/utils/post-login-redirect'
import { Button, Card } from '@southneuhof/loom-m3-vue'
import { Toast, Loader, TextInput, PasswordInput } from '@southneuhof/loom'
import { api, ApiError } from '@/framework/api'

const loginMessage = ref('')
const router = useRouter()
const loading = ref(false)
const formData = ref({ email: '', password: '' })

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.'
const CONNECTION_ERROR_MESSAGE = 'Unable to connect to the server. Please try again.'
const PERMISSION_ERROR_MESSAGE = 'Failed to load application access. Please try again.'
const NO_DESTINATION_MESSAGE = 'No pages are accessible for this account.'

async function login() {
  loading.value = true
  loginMessage.value = ''
  let errorMessage = ''
  let signedIn = false
  try {
    const result = await api.call('POST', '/api/auth/sign-in/email', { body: formData.value })
    if (!result?.user) {
      errorMessage = INVALID_CREDENTIALS_MESSAGE
      return
    }
    signedIn = true
    if (!(await refreshIdentity())) {
      errorMessage = PERMISSION_ERROR_MESSAGE
      return
    }
    const destination = resolvePostLoginRoute(router, consumePostLoginRedirect())
    if (!destination) {
      errorMessage = NO_DESTINATION_MESSAGE
      return
    }
    await router.push(destination)
  } catch (error) {
    if (signedIn) errorMessage = PERMISSION_ERROR_MESSAGE
    else if (error instanceof ApiError && error.status && error.status >= 400 && error.status < 500 && !error.postWrite) errorMessage = INVALID_CREDENTIALS_MESSAGE
    else errorMessage = CONNECTION_ERROR_MESSAGE
  } finally {
    if (signedIn && errorMessage) {
      clearIdentity()
      await api.call('POST', '/api/auth/sign-out').catch(() => undefined)
    }
    loginMessage.value = errorMessage
    loading.value = false
  }
}
</script>

<template>
  <Card variant="filled" class="bg-surface-container flex flex-col gap-16 p-8">
    <div class="flex flex-row items-center gap-8"><Logo class="w-16" /></div>
    <div class="flex flex-col gap-4">
      <div class="text-lg">Welcome to</div>
      <div class="text-4xl font-bold">Carta</div>
    </div>
    <form class="flex flex-col items-center gap-4" @submit.prevent="login">
      <TextInput class="w-full" :model-value="formData.email" @update:model-value="(value) => (formData.email = String(value))" label="Email" required />
      <PasswordInput class="w-full" :model-value="formData.password" @update:model-value="(value) => (formData.password = String(value))" label="Password" required />
      <div v-if="!loading" class="flex w-full flex-row items-center gap-2">
        <Button :disabled="loading" type="submit" class="mt-6 w-full">Login</Button>
      </div>
      <Button v-else disabled variant="tonal" class="mt-6 w-full"><Loader size="sm" class="size-5" /></Button>
    </form>
    <div class="flex w-full items-center justify-center">
      <Toast v-if="loginMessage" type="error">{{ loginMessage }}</Toast>
    </div>
    <div class="text-center text-muted">Company Ltd.</div>
  </Card>
</template>
