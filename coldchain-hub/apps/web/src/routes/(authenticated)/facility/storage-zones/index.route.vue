<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { storageZones as resource, type StorageZoneNode } from './storageZones.resource'

function subtreeFooterRows({ record }: { record: StorageZoneNode }) {
  if (!record.children.length) return []
  return [
    {
      key: `subtotal-${record.id}`,
      cells: {
        name: { text: `${record.name} Subtotal` },
        rolledUpPalletCapacity: { text: String(record.rolledUpPalletCapacity) },
        rolledUpActiveUnitCount: { text: String(record.rolledUpActiveUnitCount) },
      },
    },
  ]
}
</script>

<template>
  <ListView
    :resource="resource"
    title="Storage Zones"
    :tree="{
      rowKey: (record) => record.id,
      children: (record) => record.children,
      treeColumn: 'name',
      subtreeFooterRows,
      expandOnSearch: true,
    }"
  />
</template>
