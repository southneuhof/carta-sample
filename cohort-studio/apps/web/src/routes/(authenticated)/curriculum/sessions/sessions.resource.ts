import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { cohortRoutes, sessionRoutes } from '@/framework/routeAccess'
import { formatDate, formatTimeRange } from '@/utils/format'

const loadDetail = api.record(sessionRoutes.detail.path)
const loadCohorts = api.collection(cohortRoutes.list.path)
const sessionRecordSchema = api.recordSchema(sessionRoutes.detail.path)
export type SessionRecord = z.output<typeof sessionRecordSchema>

export const sessionStatusOptions = {
  scheduled: { label: 'Scheduled', color: 'info' as const },
  completed: { label: 'Completed', color: 'success' as const },
  cancelled: { label: 'Cancelled', color: 'error' as const },
}

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/

function normalizeTime(value: string): string {
  const trimmed = value.trim()
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(trimmed)
  return match ? `${match[1]}:${match[2]}` : trimmed
}

const querySchema = z.object({
  ...collectionQueryFields,
  status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
  cohortId: z.string().optional(),
  sort: z.enum(['sessionDate', 'startTime', 'topic', 'room', 'status', 'createdAt']).optional(),
})

const sessionFormSchema = z
  .strictObject({
    cohortId: z.string().trim().min(1, 'Cohort is required.'),
    sessionDate: z.string().regex(isoDatePattern, 'Session date is required.'),
    startTime: z.string().trim().min(1, 'Start time is required.'),
    endTime: z.string().trim().min(1, 'End time is required.'),
    topic: z.string().trim().min(1, 'Topic is required.').max(200),
    room: z.string().trim().min(1, 'Room is required.').max(120),
  })
  .superRefine((data, ctx) => {
    const start = normalizeTime(data.startTime)
    const end = normalizeTime(data.endTime)
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['startTime'], message: 'Select a valid start time.' })
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endTime'], message: 'Select a valid end time.' })
    }
    if (start && end && end <= start) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endTime'], message: 'End time must be after start time.' })
    }
  })

export const sessions = defineResource({
  key: 'sessions',
  identity: (record: SessionRecord) => record.id,
  fields: {
    sessionDate: {
      label: 'Date',
      display: { read: (record: SessionRecord) => formatDate(record.sessionDate) },
      input: { renderer: 'date', props: { placeholder: 'Select session date' } },
    },
    startTime: {
      label: 'Start Time',
      display: { label: 'Time', read: (record: SessionRecord) => formatTimeRange(record.startTime, record.endTime) },
      input: { renderer: 'time', initialValue: '18:00:00', props: { placeholder: 'Select start time' } },
    },
    endTime: {
      label: 'End Time',
      input: { renderer: 'time', initialValue: '19:30:00', props: { placeholder: 'Select end time' } },
    },
    cohortId: {
      label: 'Cohort',
      display: { read: (record: SessionRecord) => `${record.cohortCode} · ${record.courseTitle}` },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select a cohort',
          source: {
            key: 'cohorts',
            operation: 'session-cohort-options',
            scope: { pageSize: 200 },
            load: async (context) => (await loadCohorts(context)).data.map((cohort) => ({ id: cohort.id, label: `${cohort.code} - ${cohort.courseTitle}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    topic: { label: 'Topic', input: { renderer: 'text', props: { placeholder: 'Session topic' } } },
    room: { label: 'Room', input: { renderer: 'text', props: { placeholder: 'e.g. Studio Hall 2A' } } },
    instructorName: { label: 'Instructor' },
    status: {
      label: 'Status',
      display: { renderer: 'chip', props: { options: sessionStatusOptions } },
    },
    createdAt: { label: 'Created At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...sessionRoutes.list.access,
    querySchema,
    load: api.collection(sessionRoutes.list.path),
    columns: {
      sessionDate: { sortable: true, class: 'tabular-nums' },
      startTime: { label: 'Time', class: 'tabular-nums' },
      topic: { sortable: true },
      cohortId: { label: 'Cohort' },
      room: { sortable: true },
      status: { align: 'center', sortable: true },
    },
  },
  create: {
    ...sessionRoutes.create.access,
    schema: sessionFormSchema,
    fields: ['cohortId', 'sessionDate', 'startTime', 'endTime', 'topic', 'room'],
    submit: (body) =>
      api.call(sessionRoutes.create.method, sessionRoutes.create.path, {
        body: {
          cohortId: body.cohortId,
          sessionDate: body.sessionDate,
          startTime: normalizeTime(body.startTime),
          endTime: normalizeTime(body.endTime),
          topic: body.topic,
          room: body.room,
        },
      }),
  },
  detail: {
    ...sessionRoutes.detail.access,
    title: 'Session Detail',
    load: loadDetail,
    fields: ['topic', 'status', 'cohortId', 'instructorName', 'sessionDate', 'startTime', 'room', 'createdAt', 'updatedAt'],
  },
  update: {
    ...sessionRoutes.update.access,
    schema: sessionFormSchema,
    fields: ['cohortId', 'sessionDate', 'startTime', 'endTime', 'topic', 'room'],
    load: loadDetail,
    toDraft: (record) => ({
      cohortId: record.cohortId,
      sessionDate: record.sessionDate,
      startTime: `${record.startTime}:00`,
      endTime: `${record.endTime}:00`,
      topic: record.topic,
      room: record.room,
    }),
    submit: (body, { id }) =>
      api.call(sessionRoutes.update.method, sessionRoutes.update.path, {
        params: { path: { id } },
        body: {
          cohortId: body.cohortId,
          sessionDate: body.sessionDate,
          startTime: normalizeTime(body.startTime),
          endTime: normalizeTime(body.endTime),
          topic: body.topic,
          room: body.room,
        },
      }),
  },
  delete: {
    permission: api.permission('DELETE', '/sessions/delete/{id}'),
    confirmTitle: (record) => `Delete "${record.topic}"?`,
    confirmMessage: () => 'This permanently removes the scheduled session.',
    run: (record) => api.call('DELETE', '/sessions/delete/{id}', { params: { path: { id: record.id } } }),
  },
})
