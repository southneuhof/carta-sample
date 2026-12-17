<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { FormView } from '@southneuhof/loom'
import { roles as resource } from '../roles.resource'

const route = useRoute('settings-roles-edit')
const roleId = computed(() => route.params.roleId)
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="roleId" title="Edit Role" />
</template>
