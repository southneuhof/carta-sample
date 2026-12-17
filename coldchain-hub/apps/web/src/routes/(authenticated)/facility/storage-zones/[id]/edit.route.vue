<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { storageZones as resource } from '../storageZones.resource'

const route = useRoute('facility-storage-zones-edit')
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="String(route.params.id)" title="Edit Storage Zone" />
</template>
