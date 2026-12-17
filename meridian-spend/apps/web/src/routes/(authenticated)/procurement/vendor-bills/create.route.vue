<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { vendorBills as resource } from './vendorBills.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Vendor Bill" />
</template>
