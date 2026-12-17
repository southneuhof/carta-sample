<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { vendors as resource } from './vendors.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Vendor" />
</template>
