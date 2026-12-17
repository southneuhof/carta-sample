<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { FormView } from '@southneuhof/loom'
import { sessions as resource } from '../sessions.resource'

const route = useRoute('curriculum-sessions-edit')
const id = computed(() => String(route.params.id))
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="id" title="Edit Session" />
</template>
