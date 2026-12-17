<script setup lang="ts">
import { computed } from 'vue'
import { FormView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { departments as resource } from '../departments.resource'

const route = useRoute('directory-departments-edit')
const id = computed(() => String(route.params.id))
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="id" title="Edit Department" />
</template>
