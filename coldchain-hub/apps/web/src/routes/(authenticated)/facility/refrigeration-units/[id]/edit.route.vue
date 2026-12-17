<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { refrigerationUnits as resource } from '../refrigerationUnits.resource'

const route = useRoute('facility-refrigeration-units-edit')
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="String(route.params.id)" title="Edit Refrigeration Unit" />
</template>
