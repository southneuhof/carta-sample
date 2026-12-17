<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { roles as resource } from './roles.resource'
</script>

<template>
  <ListView :resource="resource" title="Roles" />
</template>
