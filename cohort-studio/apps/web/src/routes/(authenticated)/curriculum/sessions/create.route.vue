<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { sessions as resource } from './sessions.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Schedule Session" />
</template>
