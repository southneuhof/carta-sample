import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { courseModulePath, listCourseModules, writeCourseModules } from '@/framework/routeAccess'
import { formatDurationMinutes } from '@/utils/format'

const loadCourseModules = api.collection(courseModulePath)
export type SyllabusModuleRecord = Awaited<ReturnType<typeof loadCourseModules>>['data'][number]

export const moduleFormSchema = z.strictObject({
  title: z.string().trim().min(1, 'Module title is required.').max(160),
  durationMinutes: z.number().int().min(15, 'Duration must be at least 15 minutes.').max(1440),
  summary: z.string().trim().max(1000).nullable().optional(),
})

const querySchema = z.object({
  ...collectionQueryFields,
})

export function createSyllabusModulesResource(reorderable: boolean) {
  return defineResource({
    key: 'course-modules',
    identity: (record: SyllabusModuleRecord) => record.id,
    fields: {
      sortOrder: {
        label: '#',
        display: { read: (record: SyllabusModuleRecord) => String(record.sortOrder + 1) },
      },
      title: { label: 'Module Title' },
      durationMinutes: {
        label: 'Duration',
        display: { read: (record: SyllabusModuleRecord) => formatDurationMinutes(record.durationMinutes) },
      },
      summary: {
        label: 'Summary',
        display: { read: (record: SyllabusModuleRecord) => record.summary ?? '-' },
      },
    },
    list: {
      permission: listCourseModules,
      querySchema,
      load: loadCourseModules,
      reorderable,
      rowKey: 'id',
      pagination: false,
      defaultPageSize: 100,
      columns: {
        sortOrder: { align: 'end', class: 'w-12 tabular-nums' },
        title: {},
        durationMinutes: { align: 'end', class: 'tabular-nums' },
        summary: {},
      },
    },
    delete: {
      permission: writeCourseModules,
      confirmTitle: (record) => `Delete "${record.title}"?`,
      confirmMessage: () => 'This removes the syllabus module and updates the remaining sequence.',
      invalidates: ['courses'],
      run: (record) =>
        api.call('DELETE', '/courses/{courseId}/modules/{moduleId}', {
          params: { path: { courseId: record.courseId, moduleId: record.id } },
        }),
    },
  })
}
