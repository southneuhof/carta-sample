<script setup lang="ts">
import { DetailView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { storageZones as resource } from '../storageZones.resource'

const route = useRoute('facility-storage-zones-detail')
</script>

<template>
  <DetailView :resource="resource" :id="String(route.params.id)" />
</template>
