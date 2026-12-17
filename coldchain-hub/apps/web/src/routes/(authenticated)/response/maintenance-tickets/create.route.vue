<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { maintenanceTickets as resource } from './maintenanceTickets.resource'
</script>

<template>
  <FormView :resource="resource" mode="create" title="Create Maintenance Ticket" />
</template>
