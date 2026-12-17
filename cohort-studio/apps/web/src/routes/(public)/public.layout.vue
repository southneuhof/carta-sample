<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import LoginBackground from '@/assets/app/login/login-background.webp?inline'
import AppRouterView from '@/components/routing/AppRouterView.vue'

const route = useRoute()
const isLogin = computed(() => route.name === 'auth-login')
</script>

<template>
  <div
    class="flex min-h-[var(--app-content-height)] w-full items-center justify-center p-6 sm:p-8"
    :class="isLogin ? 'bg-cover' : 'bg-surface-container-low text-on-surface'"
    :style="isLogin ? { backgroundImage: `url(${LoginBackground})` } : undefined"
  >
    <div v-bind="{ 'data-public-layout-content': true }" class="w-full" :class="isLogin ? 'max-w-screen-sm' : 'max-w-screen-md'">
      <AppRouterView />
    </div>
  </div>
</template>
