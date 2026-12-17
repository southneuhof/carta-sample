<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { permissionResource as resource } from './permissions.resource'
</script>
<template><ListView :resource="resource" title="Permissions" /></template>
