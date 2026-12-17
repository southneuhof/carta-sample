<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { users as resource } from './users.resource'
</script>

<template>
  <div>
    <ListView :resource="resource" title="Users" />
  </div>
</template>
