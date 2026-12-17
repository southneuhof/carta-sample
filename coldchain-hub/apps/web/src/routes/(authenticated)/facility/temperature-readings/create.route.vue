<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { temperatureReadings as resource } from './temperatureReadings.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Log Temperature Reading" />
</template>
