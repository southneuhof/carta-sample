<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { purchaseRequests as resource } from './purchaseRequests.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Purchase Request" />
</template>
