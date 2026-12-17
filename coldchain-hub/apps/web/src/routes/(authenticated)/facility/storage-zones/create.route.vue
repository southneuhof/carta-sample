<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { storageZones as resource } from './storageZones.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Storage Zone" />
</template>
