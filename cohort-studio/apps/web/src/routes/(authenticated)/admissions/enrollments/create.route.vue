<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { enrollments as resource } from './enrollments.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Enrollment" />
</template>
