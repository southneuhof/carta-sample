<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { maintenanceTickets as resource } from '../maintenanceTickets.resource'

const route = useRoute('response-maintenance-tickets-edit')
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="String(route.params.id)" title="Edit Maintenance Ticket" />
</template>
