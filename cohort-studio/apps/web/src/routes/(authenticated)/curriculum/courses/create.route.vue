<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { courses as resource } from './courses.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Course" />
</template>
