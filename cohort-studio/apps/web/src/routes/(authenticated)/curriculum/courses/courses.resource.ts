import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { courseRoutes } from '@/framework/routeAccess'
import { formatCents } from '@/utils/format'

const loadDetail = api.record(courseRoutes.detail.path)
const courseRecordSchema = api.recordSchema(courseRoutes.detail.path)
export type CourseRecord = z.output<typeof courseRecordSchema>

export const courseCategoryLabels: Record<CourseRecord['category'], string> = {
  design: 'Design',
  engineering: 'Engineering',
  craft: 'Craft',
  leadership: 'Leadership',
}

export const courseLevelLabels: Record<CourseRecord['level'], string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
}

export const coursePublishedOptions = {
  published: { label: 'Published', color: 'success' as const },
  draft: { label: 'Draft', color: 'neutral' as const },
}

export const courseCategorySelectData = [
  { id: 'design', name: 'Design' },
  { id: 'engineering', name: 'Engineering' },
  { id: 'craft', name: 'Craft' },
  { id: 'leadership', name: 'Leadership' },
]

export const courseLevelSelectData = [
  { id: 'beginner', name: 'Beginner' },
  { id: 'intermediate', name: 'Intermediate' },
  { id: 'advanced', name: 'Advanced' },
]

export const courseCoverToneSelectData = [
  { id: 'indigo', name: 'Indigo' },
  { id: 'plum', name: 'Plum' },
  { id: 'terracotta', name: 'Terracotta' },
  { id: 'sage', name: 'Sage' },
  { id: 'amber', name: 'Amber' },
]

const querySchema = z.object({
  ...collectionQueryFields,
  category: z.enum(['design', 'engineering', 'craft', 'leadership']).optional(),
  level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  published: z.enum(['true', 'false']).optional(),
  sort: z.enum(['code', 'title', 'category', 'level', 'tuitionCents', 'durationWeeks', 'createdAt']).optional(),
})

const courseFormSchema = z.strictObject({
  code: z.string().trim().min(1, 'Course code is required.').max(32),
  title: z.string().trim().min(1, 'Course title is required.').max(160),
  category: z.enum(['design', 'engineering', 'craft', 'leadership']),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  tuitionDollars: z.number().min(0, 'Tuition must be 0 or greater.').max(500000),
  durationWeeks: z.number().int().min(1, 'Duration must be at least 1 week.').max(52),
  coverTone: z.enum(['plum', 'terracotta', 'sage', 'indigo', 'amber']),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  summary: z.string().trim().min(1, 'Summary is required.').max(2000),
  published: z.boolean(),
})

export const courses = defineResource({
  key: 'courses',
  identity: (record: CourseRecord) => record.id,
  fields: {
    code: { label: 'Code', input: { renderer: 'text', props: { placeholder: 'e.g. CRS-101' } } },
    title: { label: 'Title', input: { renderer: 'text', props: { placeholder: 'Course title' } } },
    category: {
      label: 'Category',
      display: { read: (record: CourseRecord) => courseCategoryLabels[record.category] },
      input: {
        renderer: 'select',
        initialValue: 'design',
        props: { data: courseCategorySelectData },
      },
    },
    level: {
      label: 'Level',
      display: { read: (record: CourseRecord) => courseLevelLabels[record.level] },
      input: {
        renderer: 'select',
        initialValue: 'intermediate',
        props: { data: courseLevelSelectData },
      },
    },
    published: {
      label: 'Status',
      display: {
        read: (record: CourseRecord) => (record.published ? 'published' : 'draft'),
        renderer: 'chip',
        props: { options: coursePublishedOptions },
      },
      input: {
        renderer: 'switch',
        initialValue: false,
        props: { description: 'Make this course visible for open cohort listings.' },
      },
    },
    durationWeeks: {
      label: 'Duration',
      display: { read: (record: CourseRecord) => `${record.durationWeeks} ${record.durationWeeks === 1 ? 'week' : 'weeks'}` },
      input: {
        renderer: 'number',
        initialValue: 6,
        props: { min: 1, max: 52, step: 1, suffix: 'weeks' },
      },
    },
    tuitionCents: {
      label: 'Tuition',
      display: { read: (record: CourseRecord) => formatCents(record.tuitionCents) },
    },
    tuitionDollars: {
      label: 'Tuition (USD)',
      input: {
        renderer: 'number',
        initialValue: 480,
        props: { min: 0, step: 10, prefix: '$' },
      },
    },
    moduleCount: { label: 'Modules', display: { format: 'number' } },
    activeCohortCount: { label: 'Active Cohorts', display: { format: 'number' } },
    coverTone: {
      label: 'Cover Tone',
      display: { read: (record: CourseRecord) => courseCoverToneSelectData.find((item) => item.id === record.coverTone)?.name ?? record.coverTone },
      input: {
        renderer: 'select',
        initialValue: 'indigo',
        props: { data: courseCoverToneSelectData },
      },
    },
    tags: {
      label: 'Topic Tags',
      display: { read: (record: CourseRecord) => (record.tags.length ? record.tags.join(', ') : '-') },
      input: {
        renderer: 'tag',
        initialValue: () => [],
        props: { placeholder: 'Type a tag and press comma' },
      },
    },
    summary: {
      label: 'Summary',
      input: { renderer: 'textarea', props: { rows: 4, placeholder: 'Outline what learners build in this course' } },
    },
    createdAt: { label: 'Created At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...courseRoutes.list.access,
    querySchema,
    load: api.collection(courseRoutes.list.path),
    columns: {
      code: { sortable: true, class: 'tabular-nums' },
      title: { sortable: true },
      published: { align: 'center' },
      category: { sortable: true },
      level: { sortable: true },
      durationWeeks: { sortable: true, align: 'end', class: 'tabular-nums' },
      tuitionCents: { sortable: true, align: 'end', class: 'tabular-nums' },
      moduleCount: { align: 'end', class: 'tabular-nums' },
    },
  },
  create: {
    ...courseRoutes.create.access,
    schema: courseFormSchema,
    fields: ['code', 'title', 'category', 'level', 'tuitionDollars', 'durationWeeks', 'coverTone', 'tags', 'summary', 'published'],
    submit: (body) =>
      api.call(courseRoutes.create.method, courseRoutes.create.path, {
        body: {
          code: body.code,
          title: body.title,
          category: body.category,
          level: body.level,
          tuitionCents: Math.round(body.tuitionDollars * 100),
          durationWeeks: body.durationWeeks,
          coverTone: body.coverTone,
          tags: body.tags,
          summary: body.summary,
          published: body.published,
        },
      }),
  },
  detail: {
    ...courseRoutes.detail.access,
    title: 'Course Detail',
    load: loadDetail,
    fields: ['code', 'title', 'published', 'category', 'level', 'durationWeeks', 'tuitionCents', 'moduleCount', 'activeCohortCount', 'tags', 'summary', 'createdAt', 'updatedAt'],
  },
  update: {
    ...courseRoutes.update.access,
    schema: courseFormSchema,
    fields: ['code', 'title', 'category', 'level', 'tuitionDollars', 'durationWeeks', 'coverTone', 'tags', 'summary', 'published'],
    load: loadDetail,
    toDraft: (record) => ({
      code: record.code,
      title: record.title,
      category: record.category,
      level: record.level,
      tuitionDollars: Number((record.tuitionCents / 100).toFixed(2)),
      durationWeeks: record.durationWeeks,
      coverTone: record.coverTone,
      tags: [...record.tags],
      summary: record.summary,
      published: record.published,
    }),
    submit: (body, { id }) =>
      api.call(courseRoutes.update.method, courseRoutes.update.path, {
        params: { path: { id } },
        body: {
          code: body.code,
          title: body.title,
          category: body.category,
          level: body.level,
          tuitionCents: Math.round(body.tuitionDollars * 100),
          durationWeeks: body.durationWeeks,
          coverTone: body.coverTone,
          tags: body.tags,
          summary: body.summary,
          published: body.published,
        },
      }),
  },
  delete: {
    permission: api.permission('DELETE', '/courses/delete/{id}'),
    confirmTitle: (record) => `Delete ${record.code}?`,
    confirmMessage: (record) => `This deletes ${record.title} and all syllabus modules permanently.`,
    run: (record) => api.call('DELETE', '/courses/delete/{id}', { params: { path: { id: record.id } } }),
  },
})
