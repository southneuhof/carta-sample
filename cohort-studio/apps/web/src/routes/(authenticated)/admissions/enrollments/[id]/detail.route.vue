<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ConfirmationDialog, DetailView, DialogForm, Icon, defineForm, invalidateResourceData, useFrameworkQueryClient } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { reviewEnrollmentsPermission } from '@/framework/routeAccess'
import { enrollments as resource, type EnrollmentRecord } from '../enrollments.resource'

const route = useRoute('admissions-enrollments-detail')
const id = computed(() => String(route.params.id))
const queryClient = useFrameworkQueryClient()
const canReview = computed(() => allowsPermission(reviewEnrollmentsPermission))

const reviewSchema = z.strictObject({
  reviewNotes: z.string().trim().max(2000).optional(),
})

const completeSchema = z.strictObject({
  attendancePercent: z.number().int().min(0, 'Min 0').max(100, 'Max 100'),
  reviewNotes: z.string().trim().max(2000).optional(),
})

async function refreshEnrollment() {
  await invalidateResourceData(queryClient, { resource: resource.key, id: id.value, related: ['cohorts'] })
}

function buildReviewForm(action: 'confirm' | 'waitlist', record: EnrollmentRecord) {
  return defineForm({
    schema: reviewSchema,
    fields: {
      reviewNotes: { label: 'Review Notes', renderer: 'textarea', props: { rows: 3, placeholder: 'Optional admissions notes' } },
    },
    submit: async (body) => {
      await api.call('POST', '/enrollments/{id}/status', {
        params: { path: { id: record.id } },
        body: {
          action,
          reviewNotes: body.reviewNotes?.trim() || null,
        },
      })
    },
  })
}

function buildCompleteForm(record: EnrollmentRecord) {
  return defineForm({
    schema: completeSchema,
    fields: {
      attendancePercent: { label: 'Final Attendance (%)', renderer: 'number', props: { min: 0, max: 100, step: 5, suffix: '%' } },
      reviewNotes: { label: 'Completion Notes', renderer: 'textarea', props: { rows: 3, placeholder: 'Optional completion notes' } },
    },
    submit: async (body) => {
      await api.call('POST', '/enrollments/{id}/status', {
        params: { path: { id: record.id } },
        body: {
          action: 'complete',
          attendancePercent: body.attendancePercent,
          reviewNotes: body.reviewNotes?.trim() || null,
        },
      })
    },
  })
}

async function handleWithdraw(record: EnrollmentRecord) {
  await api.call('POST', '/enrollments/{id}/status', {
    params: { path: { id: record.id } },
    body: { action: 'withdraw' },
  })
  await refreshEnrollment()
}
</script>

<template>
  <DetailView :resource="resource" :id="id">
    <template v-if="canReview" #header-actions="{ record }">
      <template v-if="record">
        <ConfirmationDialog
          v-if="record.status !== 'withdrawn' && record.status !== 'completed'"
          :title="`Withdraw ${record.referenceCode}?`"
          :message="`Withdraw ${record.studentName} from ${record.cohortCode}. This frees any confirmed seat.`"
          :on-confirm="() => handleWithdraw(record)"
        >
          <template #trigger>
            <Button variant="text" tone="error">Withdraw</Button>
          </template>
        </ConfirmationDialog>

        <DialogForm
          v-if="record.status === 'pending' || record.status === 'confirmed'"
          :key="`waitlist-${record.id}-${record.status}`"
          v-bind="buildReviewForm('waitlist', record)"
          title="Move to Waitlist"
          submit-label="Waitlist"
          :initial-data="{ reviewNotes: record.reviewNotes ?? '' }"
          @submitted="refreshEnrollment"
        >
          <template #trigger>
            <Button variant="outlined">Waitlist</Button>
          </template>
        </DialogForm>

        <DialogForm
          v-if="record.status === 'confirmed'"
          :key="`complete-${record.id}-${record.status}`"
          v-bind="buildCompleteForm(record)"
          title="Mark Enrollment Completed"
          submit-label="Mark Completed"
          :initial-data="{ attendancePercent: record.attendancePercent || 100, reviewNotes: record.reviewNotes ?? '' }"
          @submitted="refreshEnrollment"
        >
          <template #trigger>
            <Button variant="filled">
              <template #leading><Icon name="check" /></template>
              Mark Completed
            </Button>
          </template>
        </DialogForm>

        <DialogForm
          v-if="record.status === 'pending' || record.status === 'waitlisted'"
          :key="`confirm-${record.id}-${record.status}`"
          v-bind="buildReviewForm('confirm', record)"
          title="Confirm Enrollment"
          submit-label="Confirm Seat"
          :initial-data="{ reviewNotes: record.reviewNotes ?? '' }"
          @submitted="refreshEnrollment"
        >
          <template #trigger>
            <Button variant="filled">
              <template #leading><Icon name="check" /></template>
              Confirm
            </Button>
          </template>
        </DialogForm>
      </template>
    </template>
  </DetailView>
</template>
