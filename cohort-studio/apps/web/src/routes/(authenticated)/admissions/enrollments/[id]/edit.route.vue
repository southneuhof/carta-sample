<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { FormView } from '@southneuhof/loom'
import { enrollments as resource } from '../enrollments.resource'

const route = useRoute('admissions-enrollments-edit')
const id = computed(() => String(route.params.id))
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="id" title="Edit Enrollment" />
</template>
