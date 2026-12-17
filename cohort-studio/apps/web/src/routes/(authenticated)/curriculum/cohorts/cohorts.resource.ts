import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { cohortRoutes, courseRoutes } from '@/framework/routeAccess'
import { formatDate } from '@/utils/format'

const loadDetail = api.record(cohortRoutes.detail.path)
const loadCourses = api.collection(courseRoutes.list.path)
const cohortRecordSchema = api.recordSchema(cohortRoutes.detail.path)
export type CohortRecord = z.output<typeof cohortRecordSchema>

export const cohortStatusOptions = {
  planned: { label: 'Planned', color: 'neutral' as const },
  open: { label: 'Open', color: 'success' as const },
  in_progress: { label: 'In Progress', color: 'info' as const },
  completed: { label: 'Completed', color: 'secondary' as const },
}

export const cohortStatusSelectData = [
  { id: 'planned', name: 'Planned' },
  { id: 'open', name: 'Open' },
  { id: 'in_progress', name: 'In Progress' },
  { id: 'completed', name: 'Completed' },
]

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/

const querySchema = z.object({
  ...collectionQueryFields,
  status: z.enum(['planned', 'open', 'in_progress', 'completed']).optional(),
  courseId: z.string().optional(),
  registrationOpen: z.enum(['true', 'false']).optional(),
  sort: z.enum(['code', 'startDate', 'endDate', 'capacity', 'status', 'createdAt']).optional(),
})

const cohortFormSchema = z
  .strictObject({
    code: z.string().trim().min(1, 'Cohort code is required.').max(32),
    courseId: z.string().trim().min(1, 'Course is required.'),
    instructorUserId: z.string().trim().min(1, 'Instructor is required.'),
    startDate: z.string().regex(isoDatePattern, 'Start date is required.'),
    endDate: z.string().regex(isoDatePattern, 'End date is required.'),
    scheduleSummary: z.string().trim().min(1, 'Schedule summary is required.').max(160),
    capacity: z.number().int().min(1, 'Capacity must be at least 1.').max(500),
    status: z.enum(['planned', 'open', 'in_progress', 'completed']),
    registrationOpen: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.endDate < data.startDate) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'End date must be on or after start date.' })
    }
  })

export const cohorts = defineResource({
  key: 'cohorts',
  identity: (record: CohortRecord) => record.id,
  fields: {
    code: { label: 'Cohort', input: { renderer: 'text', props: { placeholder: 'e.g. COH-2026-05' } } },
    courseId: {
      label: 'Course',
      display: { read: (record: CohortRecord) => `${record.courseCode} · ${record.courseTitle}` },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select a course',
          source: {
            key: 'courses',
            operation: 'cohort-course-options',
            scope: { pageSize: 200 },
            load: async (context) => (await loadCourses(context)).data.map((course) => ({ id: course.id, label: `${course.code} - ${course.title}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    instructorUserId: {
      label: 'Instructor',
      display: { read: (record: CohortRecord) => record.instructorName },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select an instructor',
          source: {
            key: 'cohorts',
            operation: 'instructors',
            load: async () => (await api.call('GET', '/cohorts/instructors')).map((user) => ({ id: user.id, label: `${user.name} (${user.email})` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    status: {
      label: 'Status',
      display: { renderer: 'chip', props: { options: cohortStatusOptions } },
      input: {
        renderer: 'select',
        initialValue: 'planned',
        props: { data: cohortStatusSelectData },
      },
    },
    startDate: {
      label: 'Start Date',
      display: { read: (record: CohortRecord) => formatDate(record.startDate) },
      input: { renderer: 'date', props: { placeholder: 'Select start date' } },
    },
    endDate: {
      label: 'End Date',
      display: { read: (record: CohortRecord) => formatDate(record.endDate) },
      input: { renderer: 'date', props: { placeholder: 'Select end date' } },
    },
    scheduleSummary: {
      label: 'Schedule',
      input: { renderer: 'text', props: { placeholder: 'e.g. Tue & Thu, 6:00 PM UTC' } },
    },
    capacity: {
      label: 'Seats',
      display: { read: (record: CohortRecord) => `${record.confirmedCount} / ${record.capacity}` },
      input: { renderer: 'number', initialValue: 12, props: { min: 1, max: 500, step: 1 } },
    },
    seatsRemaining: { label: 'Seats Left', display: { format: 'number' } },
    pendingCount: { label: 'Pending Applications', display: { format: 'number' } },
    waitlistedCount: { label: 'Waitlisted', display: { format: 'number' } },
    registrationOpen: {
      label: 'Registration Open',
      display: { read: (record: CohortRecord) => (record.registrationOpen ? 'Open' : 'Closed') },
      input: {
        renderer: 'switch',
        initialValue: true,
        props: { description: 'Allow prospective students to apply through the public form.' },
      },
    },
    createdAt: { label: 'Created At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...cohortRoutes.list.access,
    querySchema,
    load: api.collection(cohortRoutes.list.path),
    columns: {
      code: { sortable: true, class: 'tabular-nums' },
      courseId: { label: 'Course' },
      status: { align: 'center', sortable: true },
      startDate: { sortable: true, class: 'tabular-nums' },
      instructorUserId: { label: 'Instructor' },
      capacity: { label: 'Seats', align: 'end', sortable: true, class: 'tabular-nums' },
      seatsRemaining: { align: 'end', class: 'tabular-nums' },
    },
  },
  create: {
    ...cohortRoutes.create.access,
    schema: cohortFormSchema,
    fields: ['code', 'courseId', 'instructorUserId', 'startDate', 'endDate', 'scheduleSummary', 'capacity', 'status', 'registrationOpen'],
    invalidates: ['courses'],
    submit: (body) => api.call(cohortRoutes.create.method, cohortRoutes.create.path, { body }),
  },
  detail: {
    ...cohortRoutes.detail.access,
    title: 'Cohort Detail',
    load: loadDetail,
    fields: [
      'code',
      'courseId',
      'status',
      'instructorUserId',
      'startDate',
      'endDate',
      'scheduleSummary',
      'capacity',
      'seatsRemaining',
      'pendingCount',
      'waitlistedCount',
      'registrationOpen',
      'createdAt',
      'updatedAt',
    ],
  },
  update: {
    ...cohortRoutes.update.access,
    schema: cohortFormSchema,
    fields: ['code', 'courseId', 'instructorUserId', 'startDate', 'endDate', 'scheduleSummary', 'capacity', 'status', 'registrationOpen'],
    invalidates: ['courses'],
    load: loadDetail,
    toDraft: (record) => ({
      code: record.code,
      courseId: record.courseId,
      instructorUserId: record.instructorUserId,
      startDate: record.startDate,
      endDate: record.endDate,
      scheduleSummary: record.scheduleSummary,
      capacity: record.capacity,
      status: record.status,
      registrationOpen: record.registrationOpen,
    }),
    submit: (body, { id }) => api.call(cohortRoutes.update.method, cohortRoutes.update.path, { params: { path: { id } }, body }),
  },
  delete: {
    permission: api.permission('DELETE', '/cohorts/delete/{id}'),
    confirmTitle: (record) => `Delete ${record.code}?`,
    confirmMessage: (record) => `This deletes cohort ${record.code} and its scheduled sessions permanently.`,
    invalidates: ['courses'],
    run: (record) => api.call('DELETE', '/cohorts/delete/{id}', { params: { path: { id: record.id } } }),
  },
})
