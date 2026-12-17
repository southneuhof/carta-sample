import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { cohortRoutes, enrollmentRoutes, exportEnrollmentsPermission } from '@/framework/routeAccess'
import { formatDateTime } from '@/utils/format'

const loadDetail = api.record(enrollmentRoutes.detail.path)
const loadCohorts = api.collection(cohortRoutes.list.path)
const enrollmentRecordSchema = api.recordSchema(enrollmentRoutes.detail.path)
export type EnrollmentRecord = z.output<typeof enrollmentRecordSchema>

export const enrollmentStatusOptions = {
  pending: { label: 'Pending', color: 'warning' as const },
  confirmed: { label: 'Confirmed', color: 'success' as const },
  waitlisted: { label: 'Waitlisted', color: 'info' as const },
  completed: { label: 'Completed', color: 'secondary' as const },
  withdrawn: { label: 'Withdrawn', color: 'error' as const },
}

export const experienceLevelLabels: Record<EnrollmentRecord['experienceLevel'], string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
}

export const experienceLevelSelectData = [
  { id: 'beginner', name: 'Beginner' },
  { id: 'intermediate', name: 'Intermediate' },
  { id: 'advanced', name: 'Advanced' },
]

const querySchema = z.object({
  ...collectionQueryFields,
  status: z.enum(['pending', 'confirmed', 'waitlisted', 'completed', 'withdrawn']).optional(),
  cohortId: z.string().optional(),
  experienceLevel: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  sort: z.enum(['referenceCode', 'studentName', 'status', 'experienceLevel', 'attendancePercent', 'createdAt']).optional(),
})

const createEnrollmentSchema = z.strictObject({
  cohortId: z.string().trim().min(1, 'Cohort is required.'),
  studentName: z.string().trim().min(1, 'Student name is required.').max(160),
  studentEmail: z.string().trim().email('Enter a valid email address.').max(254),
  studentPhone: z.string().trim().max(40).nullable().optional(),
  experienceLevel: z.enum(['beginner', 'intermediate', 'advanced']),
  scholarshipNote: z.string().trim().max(1000).nullable().optional(),
  reviewNotes: z.string().trim().max(2000).nullable().optional(),
})

const updateEnrollmentSchema = z.strictObject({
  studentName: z.string().trim().min(1, 'Student name is required.').max(160),
  studentEmail: z.string().trim().email('Enter a valid email address.').max(254),
  studentPhone: z.string().trim().max(40).nullable().optional(),
  experienceLevel: z.enum(['beginner', 'intermediate', 'advanced']),
  attendancePercent: z.number().int().min(0, 'Min 0').max(100, 'Max 100'),
  scholarshipNote: z.string().trim().max(1000).nullable().optional(),
  reviewNotes: z.string().trim().max(2000).nullable().optional(),
})

export const enrollments = defineResource({
  key: 'enrollments',
  identity: (record: EnrollmentRecord) => record.id,
  fields: {
    referenceCode: { label: 'Reference' },
    studentName: { label: 'Student', input: { renderer: 'text', props: { placeholder: 'Full name' } } },
    studentEmail: { label: 'Email', input: { renderer: 'text', props: { type: 'email', placeholder: 'student@example.com' } } },
    studentPhone: {
      label: 'Phone',
      display: { read: (record: EnrollmentRecord) => record.studentPhone ?? '-' },
      input: { renderer: 'text', props: { placeholder: 'Optional phone number' } },
    },
    cohortId: {
      label: 'Cohort',
      display: { read: (record: EnrollmentRecord) => `${record.cohortCode} · ${record.courseTitle}` },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select a cohort',
          source: {
            key: 'cohorts',
            operation: 'enrollment-cohort-options',
            scope: { pageSize: 200 },
            load: async (context) => (await loadCohorts(context)).data.map((cohort) => ({ id: cohort.id, label: `${cohort.code} - ${cohort.courseTitle}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    status: {
      label: 'Status',
      display: { renderer: 'chip', props: { options: enrollmentStatusOptions } },
    },
    experienceLevel: {
      label: 'Experience',
      display: { read: (record: EnrollmentRecord) => experienceLevelLabels[record.experienceLevel] },
      input: {
        renderer: 'select',
        initialValue: 'intermediate',
        props: { data: experienceLevelSelectData },
      },
    },
    attendancePercent: {
      label: 'Attendance',
      display: { read: (record: EnrollmentRecord) => `${record.attendancePercent}%` },
      input: { renderer: 'number', initialValue: 0, props: { min: 0, max: 100, step: 5, suffix: '%' } },
    },
    cohortSeatsRemaining: {
      label: 'Cohort Seats',
      display: { read: (record: EnrollmentRecord) => `${record.cohortConfirmedCount} / ${record.cohortCapacity} (${record.cohortSeatsRemaining} left)` },
    },
    scholarshipNote: {
      label: 'Scholarship Note',
      display: { read: (record: EnrollmentRecord) => record.scholarshipNote ?? '-' },
      input: { renderer: 'textarea', props: { rows: 2, placeholder: 'Optional scholarship context' } },
    },
    reviewNotes: {
      label: 'Review Notes',
      display: { read: (record: EnrollmentRecord) => record.reviewNotes ?? '-' },
      input: { renderer: 'textarea', props: { rows: 3, placeholder: 'Internal admissions notes' } },
    },
    reviewedByName: {
      label: 'Reviewed By',
      display: { read: (record: EnrollmentRecord) => record.reviewedByName ?? '-' },
    },
    reviewedAt: {
      label: 'Reviewed At',
      display: { read: (record: EnrollmentRecord) => formatDateTime(record.reviewedAt) },
    },
    createdAt: { label: 'Applied At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...enrollmentRoutes.list.access,
    querySchema,
    load: api.collection(enrollmentRoutes.list.path),
    columns: {
      referenceCode: { sortable: true, class: 'tabular-nums' },
      studentName: { sortable: true },
      cohortId: { label: 'Cohort' },
      status: { align: 'center', sortable: true },
      experienceLevel: { sortable: true },
      attendancePercent: { align: 'end', sortable: true, class: 'tabular-nums' },
      createdAt: { sortable: true, class: 'tabular-nums' },
    },
  },
  exports: {
    list: {
      permission: exportEnrollmentsPermission,
      downloads: [
        {
          label: 'Export CSV',
          run: async ({ query }) => {
            const q = query as Record<string, string | undefined>
            await api.download('/enrollments/export', {
              params: {
                query: {
                  ...(q.search ? { search: q.search } : {}),
                  ...(q.status ? { status: q.status as EnrollmentRecord['status'] } : {}),
                  ...(q.cohortId ? { cohortId: q.cohortId } : {}),
                  ...(q.experienceLevel ? { experienceLevel: q.experienceLevel as EnrollmentRecord['experienceLevel'] } : {}),
                  ...(q.sort ? { sort: q.sort as 'referenceCode' | 'studentName' | 'status' | 'experienceLevel' | 'attendancePercent' | 'createdAt' } : {}),
                  ...(q.order ? { order: q.order as 'asc' | 'desc' } : {}),
                },
              },
            })
          },
        },
      ],
    },
  },
  create: {
    ...enrollmentRoutes.create.access,
    schema: createEnrollmentSchema,
    fields: ['cohortId', 'studentName', 'studentEmail', 'studentPhone', 'experienceLevel', 'scholarshipNote', 'reviewNotes'],
    invalidates: ['cohorts'],
    submit: (body) =>
      api.call(enrollmentRoutes.create.method, enrollmentRoutes.create.path, {
        body: {
          cohortId: body.cohortId,
          studentName: body.studentName,
          studentEmail: body.studentEmail,
          studentPhone: body.studentPhone?.trim() || null,
          experienceLevel: body.experienceLevel,
          scholarshipNote: body.scholarshipNote?.trim() || null,
          reviewNotes: body.reviewNotes?.trim() || null,
        },
      }),
  },
  detail: {
    ...enrollmentRoutes.detail.access,
    title: 'Enrollment Detail',
    load: loadDetail,
    fields: [
      'referenceCode',
      'studentName',
      'studentEmail',
      'studentPhone',
      'cohortId',
      'cohortSeatsRemaining',
      'status',
      'experienceLevel',
      'attendancePercent',
      'scholarshipNote',
      'reviewNotes',
      'reviewedByName',
      'reviewedAt',
      'createdAt',
      'updatedAt',
    ],
  },
  update: {
    ...enrollmentRoutes.update.access,
    schema: updateEnrollmentSchema,
    fields: ['studentName', 'studentEmail', 'studentPhone', 'experienceLevel', 'attendancePercent', 'scholarshipNote', 'reviewNotes'],
    invalidates: ['cohorts'],
    load: loadDetail,
    toDraft: (record) => ({
      studentName: record.studentName,
      studentEmail: record.studentEmail,
      studentPhone: record.studentPhone ?? '',
      experienceLevel: record.experienceLevel,
      attendancePercent: record.attendancePercent,
      scholarshipNote: record.scholarshipNote ?? '',
      reviewNotes: record.reviewNotes ?? '',
    }),
    submit: (body, { id }) =>
      api.call(enrollmentRoutes.update.method, enrollmentRoutes.update.path, {
        params: { path: { id } },
        body: {
          studentName: body.studentName,
          studentEmail: body.studentEmail,
          studentPhone: body.studentPhone?.trim() || null,
          experienceLevel: body.experienceLevel,
          attendancePercent: body.attendancePercent,
          scholarshipNote: body.scholarshipNote?.trim() || null,
          reviewNotes: body.reviewNotes?.trim() || null,
        },
      }),
  },
  delete: {
    permission: api.permission('DELETE', '/enrollments/delete/{id}'),
    confirmTitle: (record) => `Delete ${record.referenceCode}?`,
    confirmMessage: (record) => `This permanently removes the application for ${record.studentName}.`,
    invalidates: ['cohorts'],
    run: (record) => api.call('DELETE', '/enrollments/delete/{id}', { params: { path: { id: record.id } } }),
  },
})
