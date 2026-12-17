<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { DialogForm, Icon, ListView, defineForm, invalidateResourceData, useFrameworkQueryClient } from '@southneuhof/loom'
import { Button, IconButton } from '@southneuhof/loom-m3-vue'
import { toast } from 'vue-sonner'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { listCourseModules, writeCourseModules } from '@/framework/routeAccess'
import { formatDurationMinutes } from '@/utils/format'
import { createSyllabusModulesResource, moduleFormSchema, type SyllabusModuleRecord } from './syllabusModules.resource'

definePage({ meta: { permission: listCourseModules } })

const route = useRoute('curriculum-courses-detail-syllabus')
const courseId = computed(() => String(route.params.id))
const canWrite = computed(() => allowsPermission(writeCourseModules))
const resource = computed(() => createSyllabusModulesResource(false))
const queryClient = useFrameworkQueryClient()
const reordering = ref(false)
const createFormKey = ref(0)
const draggedId = ref<string | null>(null)
const dragOverId = ref<string | null>(null)
const localOrder = ref<SyllabusModuleRecord[] | null>(null)

watch(courseId, () => {
  localOrder.value = null
  draggedId.value = null
  dragOverId.value = null
})

const createModuleForm = defineForm({
  schema: moduleFormSchema,
  fields: {
    title: { label: 'Module Title', renderer: 'text', props: { placeholder: 'e.g. Design Token Architecture' } },
    durationMinutes: { label: 'Duration (minutes)', renderer: 'number', initialValue: 90, props: { min: 15, max: 1440, step: 15, suffix: 'min' } },
    summary: { label: 'Summary', renderer: 'textarea', props: { rows: 3, placeholder: 'Optional module overview' } },
  },
  submit: async (body) => {
    await api.call('POST', '/courses/{courseId}/modules', {
      params: { path: { courseId: courseId.value } },
      body: {
        title: body.title,
        durationMinutes: body.durationMinutes,
        summary: body.summary?.trim() || null,
      },
    })
  },
})

function editModuleForm(record: SyllabusModuleRecord) {
  return defineForm({
    schema: moduleFormSchema,
    fields: {
      title: { label: 'Module Title', renderer: 'text', props: { placeholder: 'Module title' } },
      durationMinutes: { label: 'Duration (minutes)', renderer: 'number', props: { min: 15, max: 1440, step: 15, suffix: 'min' } },
      summary: { label: 'Summary', renderer: 'textarea', props: { rows: 3, placeholder: 'Optional module overview' } },
    },
    submit: async (body) => {
      await api.call('PATCH', '/courses/{courseId}/modules/{moduleId}', {
        params: { path: { courseId: courseId.value, moduleId: record.id } },
        body: {
          title: body.title,
          durationMinutes: body.durationMinutes,
          summary: body.summary?.trim() || null,
        },
      })
    },
  })
}

async function refreshModules() {
  localOrder.value = null
  await invalidateResourceData(queryClient, { resource: resource.value.key, related: ['courses'] })
}

async function handleCreated() {
  createFormKey.value += 1
  await refreshModules()
}

function visibleRows(records: SyllabusModuleRecord[]): SyllabusModuleRecord[] {
  if (localOrder.value && localOrder.value.length === records.length) {
    return localOrder.value
  }
  return records
}

async function persistOrder(nextRows: SyllabusModuleRecord[]) {
  if (!canWrite.value || reordering.value) return
  reordering.value = true
  localOrder.value = nextRows.map((row, index) => ({ ...row, sortOrder: index }))
  try {
    await api.call('POST', '/courses/{courseId}/modules/reorder', {
      params: { path: { courseId: courseId.value } },
      body: { moduleIds: nextRows.map((row) => row.id) },
    })
    await refreshModules()
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Unable to save module order.')
    await refreshModules()
  } finally {
    reordering.value = false
  }
}

function onDragStart(record: SyllabusModuleRecord, event: DragEvent) {
  if (!canWrite.value || reordering.value) {
    event.preventDefault()
    return
  }
  draggedId.value = record.id
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', record.id)
  }
}

function onDragOver(record: SyllabusModuleRecord) {
  if (!draggedId.value || draggedId.value === record.id) return
  dragOverId.value = record.id
}

async function onDrop(target: SyllabusModuleRecord, records: SyllabusModuleRecord[]) {
  const sourceId = draggedId.value
  draggedId.value = null
  dragOverId.value = null
  if (!sourceId || sourceId === target.id) return
  const current = [...visibleRows(records)]
  const fromIndex = current.findIndex((item) => item.id === sourceId)
  const toIndex = current.findIndex((item) => item.id === target.id)
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return
  const [moved] = current.splice(fromIndex, 1)
  if (!moved) return
  current.splice(toIndex, 0, moved)
  await persistOrder(current)
}

function onDragEnd() {
  draggedId.value = null
  dragOverId.value = null
}
</script>

<template>
  <ListView :resource="resource" :scope="{ courseId }" title="Syllabus" :column-controls="false">
    <template v-if="canWrite" #header-actions>
      <DialogForm :key="`create-module-${createFormKey}`" v-bind="createModuleForm" title="Add Syllabus Module" submit-label="Add Module" @submitted="handleCreated">
        <template #trigger>
          <Button variant="filled">
            <template #leading><Icon name="add" /></template>
            Add Module
          </Button>
        </template>
      </DialogForm>
    </template>

    <template v-if="canWrite" #row-actions="{ record }">
      <DialogForm
        :key="`edit-module-${record.id}`"
        v-bind="editModuleForm(record)"
        title="Edit Syllabus Module"
        submit-label="Save Changes"
        :initial-data="{
          title: record.title,
          durationMinutes: record.durationMinutes,
          summary: record.summary ?? '',
        }"
        @submitted="refreshModules"
      >
        <template #trigger>
          <IconButton variant="standard" ariaLabel="Edit module">
            <Icon name="edit" size="base" />
          </IconButton>
        </template>
      </DialogForm>
    </template>

    <template #collection="{ records, rowActions }">
      <div class="overflow-x-auto rounded-xl">
        <table class="w-full border-collapse table-auto text-sm text-on-surface">
          <thead class="bg-surface-container-high text-on-surface-variant">
            <tr>
              <th scope="col" class="w-16 whitespace-nowrap border-b border-outline-variant px-4 py-2 text-start text-xs font-semibold">#</th>
              <th scope="col" class="whitespace-nowrap border-b border-outline-variant px-4 py-2 text-start text-xs font-semibold">Module Title</th>
              <th scope="col" class="whitespace-nowrap border-b border-outline-variant px-4 py-2 text-end text-xs font-semibold">Duration</th>
              <th scope="col" class="whitespace-nowrap border-b border-outline-variant px-4 py-2 text-start text-xs font-semibold">Summary</th>
              <th v-if="canWrite" scope="col" class="w-px whitespace-nowrap border-b border-outline-variant px-4 py-2 text-right text-xs font-semibold" />
            </tr>
          </thead>
          <tbody class="divide-y divide-outline/[12%]">
            <tr
              v-for="(record, index) in visibleRows(records)"
              :key="record.id"
              :draggable="canWrite && !reordering"
              :data-module-id="record.id"
              class="group transition-colors hover:bg-primary/8"
              :class="{
                'opacity-50': draggedId === record.id,
                'bg-primary/12': dragOverId === record.id,
              }"
              @dragstart="onDragStart(record, $event)"
              @dragover.prevent="onDragOver(record)"
              @drop.prevent="onDrop(record, records)"
              @dragend="onDragEnd"
            >
              <td class="whitespace-nowrap px-4 py-3.5 tabular-nums">
                <span class="inline-flex items-center gap-1.5">
                  <Icon v-if="canWrite" name="draggable" size="base" class="cursor-grab text-on-surface-variant" data-testid="module-drag-handle" />
                  <span>{{ index + 1 }}</span>
                </span>
              </td>
              <td class="whitespace-nowrap px-4 py-3.5 font-medium text-on-surface">{{ record.title }}</td>
              <td class="whitespace-nowrap px-4 py-3.5 text-end tabular-nums text-on-surface-variant">{{ formatDurationMinutes(record.durationMinutes) }}</td>
              <td class="px-4 py-3.5 text-on-surface-variant">{{ record.summary ?? '-' }}</td>
              <td v-if="canWrite" class="w-px whitespace-nowrap px-3 py-2 text-right">
                <component :is="rowActions" :record="record" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </ListView>
</template>
