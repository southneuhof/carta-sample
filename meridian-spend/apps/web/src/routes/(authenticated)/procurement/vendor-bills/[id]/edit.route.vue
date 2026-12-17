<script setup lang="ts">
import { computed } from 'vue'
import { FormView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { vendorBills as resource } from '../vendorBills.resource'

const route = useRoute('procurement-vendor-bills-edit')
const id = computed(() => String(route.params.id))
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="id" title="Edit Vendor Bill" />
</template>
