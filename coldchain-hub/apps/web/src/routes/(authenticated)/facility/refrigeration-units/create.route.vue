<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { refrigerationUnits as resource } from './refrigerationUnits.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Refrigeration Unit" />
</template>
