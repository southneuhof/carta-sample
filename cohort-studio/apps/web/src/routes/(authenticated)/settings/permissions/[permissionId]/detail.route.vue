<script setup lang="ts">
import { useRoute } from 'vue-router'
import { DetailView } from '@southneuhof/loom'
import { permissionResource as resource } from '../permissions.resource'

const route = useRoute('settings-permissions-detail')
</script>
<template><DetailView :resource="resource" :id="String(route.params.permissionId)" /></template>
