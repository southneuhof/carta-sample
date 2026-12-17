<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { inspections as resource } from './inspections.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Schedule Inspection" />
</template>
