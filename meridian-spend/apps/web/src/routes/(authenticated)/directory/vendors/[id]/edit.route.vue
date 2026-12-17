<script setup lang="ts">
import { computed } from 'vue'
import { FormView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { vendors as resource } from '../vendors.resource'

const route = useRoute('directory-vendors-edit')
const id = computed(() => String(route.params.id))
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="id" title="Edit Vendor" />
</template>
