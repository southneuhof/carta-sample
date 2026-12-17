<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { departments as resource } from './departments.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Department" />
</template>
