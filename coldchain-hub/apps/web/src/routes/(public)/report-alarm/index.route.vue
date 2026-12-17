<script setup lang="ts">
import { ref } from 'vue'
import { Form, StatusChip, defineForm } from '@southneuhof/loom'
import { Button, Card } from '@southneuhof/loom-m3-vue'
import { z } from 'zod/v4'
import { api } from '@/framework/api'

type Receipt = {
  referenceCode: string
  status: 'new'
  severity: 'advisory' | 'critical'
  createdAt: string
}

const receipt = ref<Receipt | null>(null)
const formKey = ref(0)

const reportSchema = z
  .strictObject({
    reporterName: z.string().trim().min(1, 'Your name is required.').max(160),
    reporterEmail: z.string().trim().email('Enter a valid email address.').max(254),
    unitCode: z.string().trim().min(1, 'Unit code is required.').max(32),
    severity: z.enum(['advisory', 'critical']),
    reporterPhone: z.string().trim().max(40).optional(),
    bayLocation: z.string().trim().max(120).optional(),
    summary: z.string().trim().min(1, 'Alarm summary is required.').max(2000),
  })
  .superRefine((data, ctx) => {
    if (data.severity === 'critical') {
      if (!data.reporterPhone || data.reporterPhone.trim().length === 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['reporterPhone'], message: 'Phone number is required for critical alarms.' })
      }
      if (!data.bayLocation || data.bayLocation.trim().length === 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['bayLocation'], message: 'Bay location is required for critical alarms.' })
      }
    }
  })

const form = defineForm({
  schema: reportSchema,
  fields: {
    reporterName: { label: 'Your Name', renderer: 'text', props: { placeholder: 'Full name' } },
    reporterEmail: { label: 'Email', renderer: 'text', props: { type: 'email', placeholder: 'name@company.com' } },
    unitCode: { label: 'Refrigeration Unit Code', renderer: 'text', props: { placeholder: 'e.g. RF-201' } },
    severity: {
      label: 'Severity',
      renderer: 'radio',
      initialValue: 'advisory',
      props: {
        variant: 'chip',
        data: [
          { id: 'advisory', name: 'Advisory' },
          { id: 'critical', name: 'Critical' },
        ],
      },
    },
    reporterPhone: (ctx) => ({
      label: 'Phone Number',
      renderer: 'text',
      required: ctx.draft.severity === 'critical',
      props: { placeholder: '+1-555-0100' },
    }),
    bayLocation: (ctx) => ({
      label: 'Bay Location',
      renderer: 'text',
      required: ctx.draft.severity === 'critical',
      props: { placeholder: 'e.g. South Dock Bay 4' },
    }),
    summary: {
      label: 'Alarm Summary',
      renderer: 'textarea',
      props: { rows: 4, placeholder: 'Describe the temperature reading or equipment issue' },
    },
  },
  submit: async (body) => {
    const res = await api.call('POST', '/public/excursion-alarms', {
      body: {
        reporterName: body.reporterName,
        reporterEmail: body.reporterEmail,
        unitCode: body.unitCode,
        severity: body.severity,
        reporterPhone: body.reporterPhone?.trim() || null,
        bayLocation: body.bayLocation?.trim() || null,
        summary: body.summary,
      },
    })
    receipt.value = res
    return res
  },
})

const severityOptions = {
  critical: { label: 'Critical', color: 'error' as const },
  advisory: { label: 'Advisory', color: 'info' as const },
}

function resetReport() {
  receipt.value = null
  formKey.value += 1
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <header class="flex flex-col gap-1">
      <h1 class="text-2xl font-semibold text-on-surface">Report Excursion Alarm</h1>
    </header>

    <Card v-if="receipt" variant="outlined" class="bg-surface-container p-6 gap-4">
      <div class="flex items-center justify-between gap-2">
        <div class="text-sm text-on-surface-variant">Tracking Reference</div>
        <StatusChip :value="receipt.severity" :options="severityOptions" />
      </div>
      <div class="text-3xl font-semibold tracking-wide tabular-nums text-on-surface" data-testid="alarm-reference-code">
        {{ receipt.referenceCode }}
      </div>
      <p class="text-sm text-on-surface-variant">Your excursion alarm has been logged for response triage. Keep this reference code for follow-up.</p>
      <div>
        <Button variant="outlined" @click="resetReport">Report Another Alarm</Button>
      </div>
    </Card>

    <Card v-else variant="outlined" class="bg-surface-container p-6 gap-4">
      <Form :key="formKey" v-bind="form" submit-label="Submit Alarm" />
    </Card>
  </div>
</template>
