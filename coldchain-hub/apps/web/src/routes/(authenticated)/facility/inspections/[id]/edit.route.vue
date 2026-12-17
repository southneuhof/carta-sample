<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { inspections as resource } from '../inspections.resource'

const route = useRoute('facility-inspections-edit')
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="String(route.params.id)" title="Edit Inspection" />
</template>
