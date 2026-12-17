<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { roles as resource } from './roles.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Role" />
</template>
