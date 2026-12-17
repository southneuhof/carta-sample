<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { cohorts as resource } from './cohorts.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Cohort" />
</template>
