<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Form, Icon, Loader, StatusChip, defineForm } from '@southneuhof/loom'
import { Button, Card } from '@southneuhof/loom-m3-vue'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { formatCents, formatDate } from '@/utils/format'

type PublicCohort = Awaited<ReturnType<typeof loadPublicCohorts>>[number]

type Receipt = {
  referenceCode: string
  status: 'pending'
  cohortCode: string
  courseTitle: string
  createdAt: string
}

async function loadPublicCohorts() {
  return api.call('GET', '/public/cohorts')
}

const cohorts = ref<PublicCohort[]>([])
const loading = ref(true)
const loadError = ref<string | null>(null)
const receipt = ref<Receipt | null>(null)
const formKey = ref(0)

async function fetchCohorts() {
  loading.value = true
  loadError.value = null
  try {
    cohorts.value = await loadPublicCohorts()
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : 'Unable to load open cohorts.'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void fetchCohorts()
})

const cohortOptions = computed(() =>
  cohorts.value.map((cohort) => ({
    id: cohort.id,
    name: `${cohort.code} · ${cohort.courseTitle} (${formatDate(cohort.startDate)}, ${formatCents(cohort.tuitionCents)}, ${cohort.seatsRemaining} seats left)`,
  }))
)

const applySchema = z.strictObject({
  cohortId: z.string().trim().min(1, 'Select a cohort.'),
  studentName: z.string().trim().min(1, 'Your name is required.').max(160),
  studentEmail: z.string().trim().email('Enter a valid email address.').max(254),
  studentPhone: z.string().trim().max(40).optional(),
  experienceLevel: z.enum(['beginner', 'intermediate', 'advanced']),
  scholarshipNote: z.string().trim().max(1000).optional(),
})

const form = computed(() =>
  defineForm({
    schema: applySchema,
    fields: {
      cohortId: {
        label: 'Cohort',
        renderer: 'select',
        initialValue: cohorts.value[0]?.id ?? '',
        props: {
          placeholder: 'Choose an open cohort',
          data: cohortOptions.value,
        },
      },
      studentName: { label: 'Full Name', renderer: 'text', props: { placeholder: 'Your full name' } },
      studentEmail: { label: 'Email', renderer: 'text', props: { type: 'email', placeholder: 'you@example.com' } },
      studentPhone: { label: 'Phone Number', renderer: 'text', props: { placeholder: 'Optional contact number' } },
      experienceLevel: {
        label: 'Experience Level',
        renderer: 'radio',
        initialValue: 'intermediate',
        props: {
          variant: 'chip',
          data: [
            { id: 'beginner', name: 'Beginner' },
            { id: 'intermediate', name: 'Intermediate' },
            { id: 'advanced', name: 'Advanced' },
          ],
        },
      },
      scholarshipNote: {
        label: 'Scholarship or Background Note',
        renderer: 'textarea',
        props: { rows: 3, placeholder: 'Optional goals or scholarship request' },
      },
    },
    submit: async (body) => {
      const created = await api.call('POST', '/public/enrollments', {
        body: {
          cohortId: body.cohortId,
          studentName: body.studentName,
          studentEmail: body.studentEmail,
          studentPhone: body.studentPhone?.trim() || null,
          experienceLevel: body.experienceLevel,
          scholarshipNote: body.scholarshipNote?.trim() || null,
        },
      })
      receipt.value = created
      return created
    },
  })
)

const receiptStatusOptions = {
  pending: { label: 'Pending Review', color: 'warning' as const },
}

function resetApplication() {
  receipt.value = null
  formKey.value += 1
  void fetchCohorts()
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <header class="flex flex-wrap items-center justify-between gap-2">
      <h1 class="text-2xl font-semibold text-on-surface">Cohort Application</h1>
      <RouterLink :to="{ name: 'dashboard' }" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
        <span>Back to Dashboard</span>
        <Icon name="arrow-right-up" class="text-base" />
      </RouterLink>
    </header>

    <Card v-if="receipt" variant="outlined" class="bg-surface-container p-6 gap-4">
      <div class="flex items-center justify-between gap-2">
        <div class="text-sm text-on-surface-variant">Application Reference</div>
        <StatusChip :value="receipt.status" :options="receiptStatusOptions" />
      </div>
      <div class="text-3xl font-semibold tracking-wide tabular-nums text-on-surface" data-testid="enrollment-reference-code">
        {{ receipt.referenceCode }}
      </div>
      <div class="text-sm text-on-surface">{{ receipt.cohortCode }} · {{ receipt.courseTitle }}</div>
      <p class="text-sm text-on-surface-variant">Your application has been submitted for admissions review. Keep this reference code for follow-up.</p>
      <div class="flex flex-wrap items-center gap-2">
        <Button variant="outlined" @click="resetApplication">Submit Another Application</Button>
        <RouterLink v-slot="{ href, navigate }" custom :to="{ name: 'admissions-enrollments' }">
          <Button as="a" variant="filled" v-bind="{ href }" @click="navigate">
            View in Enrollments
            <template #trailing><Icon name="arrow-right-up" /></template>
          </Button>
        </RouterLink>
      </div>
    </Card>

    <template v-else>
      <div v-if="loading" class="flex justify-center py-10">
        <Loader />
      </div>

      <Card v-else-if="loadError" variant="outlined" class="bg-surface-container p-6 gap-3">
        <div class="text-sm text-error">{{ loadError }}</div>
        <div>
          <Button variant="outlined" @click="fetchCohorts">Retry</Button>
        </div>
      </Card>

      <Card v-else-if="!cohorts.length" variant="outlined" class="bg-surface-container p-6 gap-2">
        <div class="text-base font-medium text-on-surface">No Open Cohorts</div>
        <p class="text-sm text-on-surface-variant">Registration is currently closed for all scheduled cohorts.</p>
      </Card>

      <template v-else>
        <Card variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
          <div class="text-sm font-medium text-on-surface">Open Cohorts</div>
          <div class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
            <div v-for="cohort in cohorts" :key="cohort.id" class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div class="min-w-0">
                <div class="text-sm font-medium text-on-surface tabular-nums">{{ cohort.code }} · {{ cohort.courseTitle }}</div>
                <div class="text-xs text-on-surface-variant tabular-nums">Starts {{ formatDate(cohort.startDate) }} · {{ cohort.scheduleSummary }} · {{ cohort.durationWeeks }} weeks</div>
              </div>
              <div class="text-right text-xs text-on-surface-variant tabular-nums">
                <div class="text-sm font-medium text-on-surface">{{ formatCents(cohort.tuitionCents) }}</div>
                <div>{{ cohort.seatsRemaining }} {{ cohort.seatsRemaining === 1 ? 'seat' : 'seats' }} left</div>
              </div>
            </div>
          </div>
        </Card>

        <Card variant="outlined" class="bg-surface-container p-6 gap-4">
          <Form :key="`${formKey}-${cohorts.length}`" v-bind="form" submit-label="Submit Application" />
        </Card>
      </template>
    </template>
  </div>
</template>
