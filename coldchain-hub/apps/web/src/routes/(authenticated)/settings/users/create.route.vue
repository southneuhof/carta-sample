<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { users as resource } from './users.resource'
</script>

<template><FormView :resource="resource" mode="create" title="Create User" /></template>
