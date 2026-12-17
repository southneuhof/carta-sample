import { pathToFileURL } from 'node:url'
import { eq, inArray, notInArray, sql } from 'drizzle-orm'
import { closeDb, getDb } from '../src/db'
import { invalidateIdentityCache, permissionCatalog, type PermissionCode } from '../src/identity'
import { getSignUpAuth } from '../src/routes/auth/auth'
import { cohorts } from '../src/routes/(authenticated)/cohorts/schema'
import { courses, syllabusModules } from '../src/routes/(authenticated)/courses/schema'
import { enrollments } from '../src/routes/(authenticated)/enrollments/schema'
import { permissions } from '../src/routes/(authenticated)/permissions/schema'
import { roleAssignments, rolePermissions, roles } from '../src/routes/(authenticated)/roles/schema'
import { cohortSessions } from '../src/routes/(authenticated)/sessions/schema'
import { users } from '../src/routes/(authenticated)/users/schema'
import { assertConnectedE2eTarget } from './e2e-target'

const seedEmail = process.env.CARTA_ADMIN_EMAIL ?? 'admin@example.com'
const seedPassword = process.env.CARTA_ADMIN_PASSWORD ?? 'demo-password'

const operationalRoles: Array<{ roleCode: string; name: string; description: string; permissionCodes: PermissionCode[] }> = [
  {
    roleCode: 'program_coordinator',
    name: 'Program Coordinator',
    description: 'Manage cohorts, sessions, and student enrollments.',
    permissionCodes: [
      'read-courses',
      'read-cohorts',
      'write-cohorts',
      'read-enrollments',
      'review-enrollments',
      'export-enrollments',
      'read-sessions',
      'write-sessions',
    ],
  },
  {
    roleCode: 'lead_instructor',
    name: 'Lead Instructor',
    description: 'Author courses, maintain syllabus modules, and run cohort sessions.',
    permissionCodes: [
      'read-courses',
      'write-courses',
      'read-cohorts',
      'read-enrollments',
      'read-sessions',
      'write-sessions',
    ],
  },
  {
    roleCode: 'admissions_reviewer',
    name: 'Admissions Reviewer',
    description: 'Review student applications and export admissions records.',
    permissionCodes: [
      'read-courses',
      'read-cohorts',
      'read-enrollments',
      'review-enrollments',
      'export-enrollments',
    ],
  },
]

async function seedAuthorization() {
  const db = getDb()
  const grants = await db
    .insert(permissions)
    .values(permissionCatalog.map(([code, name, description]) => ({
      id: `permission-${code}`,
      permissionCode: code,
      name,
      description,
      active: true,
    })))
    .onConflictDoUpdate({
      target: permissions.permissionCode,
      set: { name: sql`excluded.name`, description: sql`excluded.description`, active: true },
    })
    .returning({ permissionId: permissions.id, permissionCode: permissions.permissionCode })
  await db.update(permissions).set({ active: false })
    .where(notInArray(permissions.permissionCode, permissionCatalog.map(([code]) => code)))

  const permissionIdByCode = new Map(grants.map((g) => [g.permissionCode, g.permissionId]))

  const [adminRole] = await db
    .insert(roles)
    .values({ roleCode: 'administrator', name: 'Administrator', description: 'Full system administration.', active: true })
    .onConflictDoUpdate({
      target: roles.roleCode,
      set: { name: sql`excluded.name`, description: sql`excluded.description`, active: true },
    })
    .returning({ id: roles.id })
  await db.update(rolePermissions).set({ active: false }).where(eq(rolePermissions.roleId, adminRole.id))
  await db.insert(rolePermissions)
    .values(grants.map(({ permissionId }) => ({ roleId: adminRole.id, permissionId, active: true })))
    .onConflictDoUpdate({ target: [rolePermissions.roleId, rolePermissions.permissionId], set: { active: true } })

  const roleIdsByCode = new Map<string, string>([['administrator', adminRole.id]])
  for (const spec of operationalRoles) {
    const [role] = await db
      .insert(roles)
      .values({ roleCode: spec.roleCode, name: spec.name, description: spec.description, active: true })
      .onConflictDoUpdate({
        target: roles.roleCode,
        set: { name: sql`excluded.name`, description: sql`excluded.description`, active: true },
      })
      .returning({ id: roles.id })
    roleIdsByCode.set(spec.roleCode, role.id)
    await db.update(rolePermissions).set({ active: false }).where(eq(rolePermissions.roleId, role.id))
    const rolePermRows = spec.permissionCodes
      .map((code) => permissionIdByCode.get(code))
      .filter((id): id is string => Boolean(id))
      .map((permissionId) => ({ roleId: role.id, permissionId, active: true }))
    if (rolePermRows.length > 0) {
      await db.insert(rolePermissions)
        .values(rolePermRows)
        .onConflictDoUpdate({ target: [rolePermissions.roleId, rolePermissions.permissionId], set: { active: true } })
    }
  }

  invalidateIdentityCache()
  return roleIdsByCode
}

async function ensureUser(name: string, email: string, password: string, roleId: string) {
  const db = getDb()
  let user = (await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1))[0]
  if (!user) {
    const result = await getSignUpAuth().api.signUpEmail({
      body: { name, email, password },
    })
    if (!result.user?.id) throw new Error(`User creation failed for ${email}.`)
    user = { id: result.user.id }
  }
  await db.update(users).set({ name, statusCode: 'active' }).where(eq(users.id, user.id))
  await db.insert(roleAssignments)
    .values({ userId: user.id, roleId, active: true })
    .onConflictDoUpdate({
      target: [roleAssignments.userId, roleAssignments.roleId],
      set: { active: true, updatedAt: new Date().toISOString() },
    })
  return user.id
}

async function seedCohortStudioData(actorIds: { adminId: string; claireId: string; tomasId: string; nadiaId: string }) {
  const db = getDb()

  const courseSpecs = [
    {
      id: 'course-crs-101',
      code: 'CRS-101',
      title: 'Design Systems in Practice',
      category: 'design' as const,
      level: 'intermediate' as const,
      tuitionCents: 68000,
      durationWeeks: 6,
      tags: ['tokens', 'figma', 'accessibility'],
      coverTone: 'plum' as const,
      summary: 'Build component libraries, token hierarchies, and governance workflows for product teams.',
      published: true,
      modules: [
        { id: 'mod-crs101-1', sortOrder: 0, title: 'Design Token Architecture', durationMinutes: 90, summary: 'Define color, spacing, and typography tiers for multi-theme interfaces.' },
        { id: 'mod-crs101-2', sortOrder: 1, title: 'Accessible Component APIs', durationMinutes: 120, summary: 'Keyboard navigation, ARIA contracts, and state-layer patterns.' },
        { id: 'mod-crs101-3', sortOrder: 2, title: 'Figma to Code Parity', durationMinutes: 90, summary: 'Align design variables with component props and documentation.' },
        { id: 'mod-crs101-4', sortOrder: 3, title: 'Adoption & Versioning Review', durationMinutes: 75, summary: 'Release checklists, deprecation policies, and studio critique.' },
      ],
    },
    {
      id: 'course-crs-204',
      code: 'CRS-204',
      title: 'TypeScript API Engineering',
      category: 'engineering' as const,
      level: 'advanced' as const,
      tuitionCents: 84000,
      durationWeeks: 8,
      tags: ['typescript', 'postgres', 'openapi'],
      coverTone: 'indigo' as const,
      summary: 'Design strict HTTP contracts, transactional Postgres queries, and resilient backend services.',
      published: true,
      modules: [
        { id: 'mod-crs204-1', sortOrder: 0, title: 'Schema-First OpenAPI Contracts', durationMinutes: 90, summary: 'Validate boundaries with Zod and generate type-safe clients.' },
        { id: 'mod-crs204-2', sortOrder: 1, title: 'Row Locking & Concurrency', durationMinutes: 120, summary: 'Prevent oversubscription with transactional FOR UPDATE locks.' },
        { id: 'mod-crs204-3', sortOrder: 2, title: 'Role-Based Access Control', durationMinutes: 90, summary: 'Compose permission scopes and audit trails across modules.' },
        { id: 'mod-crs204-4', sortOrder: 3, title: 'Integration Testing & Deployment', durationMinutes: 105, summary: 'Deterministic fixtures, migration checks, and production rollouts.' },
      ],
    },
    {
      id: 'course-crs-115',
      code: 'CRS-115',
      title: 'Ceramic Glaze Chemistry',
      category: 'craft' as const,
      level: 'beginner' as const,
      tuitionCents: 42000,
      durationWeeks: 4,
      tags: ['ceramics', 'kiln', 'studio-craft'],
      coverTone: 'terracotta' as const,
      summary: 'Mix reliable stoneware glazes, run line blends, and diagnose firing results in the studio.',
      published: true,
      modules: [
        { id: 'mod-crs115-1', sortOrder: 0, title: 'Oxides, Fluxes & Glass Formers', durationMinutes: 90, summary: 'Core raw materials and safe studio weighing habits.' },
        { id: 'mod-crs115-2', sortOrder: 1, title: 'Line Blends & Test Tiles', durationMinutes: 120, summary: 'Prepare numbered test tiles across glaze thickness ratios.' },
        { id: 'mod-crs115-3', sortOrder: 2, title: 'Cone 6 Firing Schedules', durationMinutes: 90, summary: 'Ramp rates, hold times, and controlled cooling curves.' },
        { id: 'mod-crs115-4', sortOrder: 3, title: 'Surface Defect Troubleshooting', durationMinutes: 75, summary: 'Resolve crazing, shivering, and pinholing on studio ware.' },
      ],
    },
    {
      id: 'course-crs-310',
      code: 'CRS-310',
      title: 'Technical Staff Leadership',
      category: 'leadership' as const,
      level: 'advanced' as const,
      tuitionCents: 95000,
      durationWeeks: 6,
      tags: ['strategy', 'architecture', 'mentoring'],
      coverTone: 'sage' as const,
      summary: 'Lead cross-team technical decisions, write crisp RFCs, and coach senior contributors.',
      published: true,
      modules: [
        { id: 'mod-crs310-1', sortOrder: 0, title: 'Writing Decision-Ready RFCs', durationMinutes: 90, summary: 'Frame trade-offs, constraints, and non-goals concisely.' },
        { id: 'mod-crs310-2', sortOrder: 1, title: 'Cross-Team Alignment Loops', durationMinutes: 90, summary: 'Run design reviews without blocking delivery momentum.' },
        { id: 'mod-crs310-3', sortOrder: 2, title: 'Incident Reviews & Systemic Fixes', durationMinutes: 90, summary: 'Turn operational friction into durable engineering investments.' },
        { id: 'mod-crs310-4', sortOrder: 3, title: 'Mentoring & Sponsorship Practice', durationMinutes: 75, summary: 'Structure feedback and growth plans for staff-track peers.' },
      ],
    },
    {
      id: 'course-crs-140',
      code: 'CRS-140',
      title: 'Editorial Typography Workshop',
      category: 'design' as const,
      level: 'beginner' as const,
      tuitionCents: 36000,
      durationWeeks: 4,
      tags: ['typography', 'grid', 'print'],
      coverTone: 'amber' as const,
      summary: 'Craft readable modular scales, baseline grids, and print-ready editorial spreads.',
      published: false,
      modules: [
        { id: 'mod-crs140-1', sortOrder: 0, title: 'Optical Hierarchy & Micro-Typography', durationMinutes: 90, summary: 'Measure, leading, kerning, and tabular numerals.' },
        { id: 'mod-crs140-2', sortOrder: 1, title: 'Swiss Grid Composition', durationMinutes: 90, summary: 'Construct multi-column layouts for long-form essays.' },
        { id: 'mod-crs140-3', sortOrder: 2, title: 'Variable Font Pairing', durationMinutes: 75, summary: 'Balance serif and sans-serif voices across digital and print.' },
      ],
    },
  ]

  for (const spec of courseSpecs) {
    const [saved] = await db
      .insert(courses)
      .values({
        id: spec.id,
        code: spec.code,
        title: spec.title,
        category: spec.category,
        level: spec.level,
        tuitionCents: spec.tuitionCents,
        durationWeeks: spec.durationWeeks,
        tags: spec.tags,
        coverTone: spec.coverTone,
        summary: spec.summary,
        published: spec.published,
        createdByUserId: actorIds.tomasId,
        updatedByUserId: actorIds.tomasId,
      })
      .onConflictDoUpdate({
        target: courses.code,
        set: {
          title: sql`excluded.title`,
          category: sql`excluded.category`,
          level: sql`excluded.level`,
          tuitionCents: sql`excluded.tuition_cents`,
          durationWeeks: sql`excluded.duration_weeks`,
          tags: sql`excluded.tags`,
          coverTone: sql`excluded.cover_tone`,
          summary: sql`excluded.summary`,
          published: sql`excluded.published`,
          updatedByUserId: actorIds.tomasId,
        },
      })
      .returning({ id: courses.id })

    await db.delete(syllabusModules).where(eq(syllabusModules.courseId, saved.id))
    await db.insert(syllabusModules).values(
      spec.modules.map((mod) => ({
        id: mod.id,
        courseId: saved.id,
        sortOrder: mod.sortOrder,
        title: mod.title,
        durationMinutes: mod.durationMinutes,
        summary: mod.summary,
        createdByUserId: actorIds.tomasId,
        updatedByUserId: actorIds.tomasId,
      })),
    )
  }

  const seededCourses = await db.select({ id: courses.id, code: courses.code }).from(courses)
  const courseIdByCode = new Map(seededCourses.map((c) => [c.code, c.id]))

  const cohortSpecs = [
    {
      id: 'cohort-2026-01',
      code: 'COH-2026-01',
      courseId: courseIdByCode.get('CRS-101')!,
      instructorUserId: actorIds.tomasId,
      startDate: '2026-06-09',
      endDate: '2026-07-16',
      scheduleSummary: 'Tue & Thu, 6:00 PM UTC',
      capacity: 12,
      registrationOpen: true,
      status: 'open' as const,
    },
    {
      id: 'cohort-2026-02',
      code: 'COH-2026-02',
      courseId: courseIdByCode.get('CRS-204')!,
      instructorUserId: actorIds.tomasId,
      startDate: '2026-06-15',
      endDate: '2026-08-05',
      scheduleSummary: 'Mon & Wed, 5:30 PM UTC',
      capacity: 3,
      registrationOpen: true,
      status: 'open' as const,
    },
    {
      id: 'cohort-2026-03',
      code: 'COH-2026-03',
      courseId: courseIdByCode.get('CRS-115')!,
      instructorUserId: actorIds.claireId,
      startDate: '2026-05-04',
      endDate: '2026-05-29',
      scheduleSummary: 'Sat, 2:00 PM UTC',
      capacity: 8,
      registrationOpen: false,
      status: 'in_progress' as const,
    },
    {
      id: 'cohort-2026-04',
      code: 'COH-2026-04',
      courseId: courseIdByCode.get('CRS-310')!,
      instructorUserId: actorIds.adminId,
      startDate: '2026-09-08',
      endDate: '2026-10-15',
      scheduleSummary: 'Tue & Thu, 4:00 PM UTC',
      capacity: 10,
      registrationOpen: false,
      status: 'planned' as const,
    },
    {
      id: 'cohort-2026-00',
      code: 'COH-2026-00',
      courseId: courseIdByCode.get('CRS-101')!,
      instructorUserId: actorIds.tomasId,
      startDate: '2026-02-03',
      endDate: '2026-03-12',
      scheduleSummary: 'Tue & Thu, 6:00 PM UTC',
      capacity: 10,
      registrationOpen: false,
      status: 'completed' as const,
    },
  ]

  for (const spec of cohortSpecs) {
    await db
      .insert(cohorts)
      .values({
        ...spec,
        createdByUserId: actorIds.claireId,
        updatedByUserId: actorIds.claireId,
      })
      .onConflictDoUpdate({
        target: cohorts.code,
        set: {
          courseId: sql`excluded.course_id`,
          instructorUserId: sql`excluded.instructor_user_id`,
          startDate: sql`excluded.start_date`,
          endDate: sql`excluded.end_date`,
          scheduleSummary: sql`excluded.schedule_summary`,
          capacity: sql`excluded.capacity`,
          registrationOpen: sql`excluded.registration_open`,
          status: sql`excluded.status`,
          updatedByUserId: actorIds.claireId,
        },
      })
  }

  const seededCohorts = await db.select({ id: cohorts.id, code: cohorts.code }).from(cohorts)
  const cohortIdByCode = new Map(seededCohorts.map((c) => [c.code, c.id]))

  const enrollmentSpecs = [
    {
      id: 'enr-202601',
      referenceCode: 'ENR-202601',
      cohortId: cohortIdByCode.get('COH-2026-01')!,
      studentName: 'Hannah Park',
      studentEmail: 'hannah.park@studio.example',
      studentPhone: '+1-555-0114',
      experienceLevel: 'intermediate' as const,
      scholarshipNote: null,
      status: 'pending' as const,
      attendancePercent: 0,
      reviewNotes: null,
      reviewedByUserId: null,
      reviewedAt: null,
    },
    {
      id: 'enr-202602',
      referenceCode: 'ENR-202602',
      cohortId: cohortIdByCode.get('COH-2026-02')!,
      studentName: 'Mateo Alvarez',
      studentEmail: 'mateo.alvarez@studio.example',
      studentPhone: '+1-555-0162',
      experienceLevel: 'advanced' as const,
      scholarshipNote: 'Requesting partial tuition grant through community fellowship.',
      status: 'pending' as const,
      attendancePercent: 0,
      reviewNotes: null,
      reviewedByUserId: null,
      reviewedAt: null,
    },
    {
      id: 'enr-202603',
      referenceCode: 'ENR-202603',
      cohortId: cohortIdByCode.get('COH-2026-01')!,
      studentName: 'Sora Takahashi',
      studentEmail: 'sora.takahashi@studio.example',
      studentPhone: '+1-555-0128',
      experienceLevel: 'intermediate' as const,
      scholarshipNote: null,
      status: 'confirmed' as const,
      attendancePercent: 0,
      reviewNotes: 'Portfolio verified with strong component documentation.',
      reviewedByUserId: actorIds.nadiaId,
      reviewedAt: '2026-05-02T10:30:00.000Z',
    },
    {
      id: 'enr-202604',
      referenceCode: 'ENR-202604',
      cohortId: cohortIdByCode.get('COH-2026-02')!,
      studentName: 'Devon Brooks',
      studentEmail: 'devon.brooks@studio.example',
      studentPhone: '+1-555-0188',
      experienceLevel: 'advanced' as const,
      scholarshipNote: null,
      status: 'confirmed' as const,
      attendancePercent: 0,
      reviewNotes: 'Confirmed seat in summer API cohort.',
      reviewedByUserId: actorIds.nadiaId,
      reviewedAt: '2026-05-03T14:00:00.000Z',
    },
    {
      id: 'enr-202605',
      referenceCode: 'ENR-202605',
      cohortId: cohortIdByCode.get('COH-2026-02')!,
      studentName: 'Lina Lindholm',
      studentEmail: 'lina.lindholm@studio.example',
      studentPhone: null,
      experienceLevel: 'intermediate' as const,
      scholarshipNote: null,
      status: 'confirmed' as const,
      attendancePercent: 0,
      reviewNotes: 'Confirmed after prerequisite review.',
      reviewedByUserId: actorIds.claireId,
      reviewedAt: '2026-05-04T09:15:00.000Z',
    },
    {
      id: 'enr-202606',
      referenceCode: 'ENR-202606',
      cohortId: cohortIdByCode.get('COH-2026-02')!,
      studentName: 'Amir Mansour',
      studentEmail: 'amir.mansour@studio.example',
      studentPhone: '+1-555-0177',
      experienceLevel: 'intermediate' as const,
      scholarshipNote: null,
      status: 'waitlisted' as const,
      attendancePercent: 0,
      reviewNotes: 'Queued for next seat opening in COH-2026-02.',
      reviewedByUserId: actorIds.nadiaId,
      reviewedAt: '2026-05-05T16:45:00.000Z',
    },
    {
      id: 'enr-202607',
      referenceCode: 'ENR-202607',
      cohortId: cohortIdByCode.get('COH-2026-03')!,
      studentName: 'Chloe Moreau',
      studentEmail: 'chloe.moreau@studio.example',
      studentPhone: '+1-555-0139',
      experienceLevel: 'beginner' as const,
      scholarshipNote: null,
      status: 'confirmed' as const,
      attendancePercent: 85,
      reviewNotes: 'Active in kiln studio cohort.',
      reviewedByUserId: actorIds.claireId,
      reviewedAt: '2026-04-20T11:20:00.000Z',
    },
    {
      id: 'enr-202608',
      referenceCode: 'ENR-202608',
      cohortId: cohortIdByCode.get('COH-2026-00')!,
      studentName: 'Noah Osei',
      studentEmail: 'noah.osei@studio.example',
      studentPhone: '+1-555-0155',
      experienceLevel: 'intermediate' as const,
      scholarshipNote: null,
      status: 'completed' as const,
      attendancePercent: 96,
      reviewNotes: 'Completed capstone design system audit with distinction.',
      reviewedByUserId: actorIds.nadiaId,
      reviewedAt: '2026-03-14T18:00:00.000Z',
    },
  ]

  for (const spec of enrollmentSpecs) {
    await db
      .insert(enrollments)
      .values({
        ...spec,
        createdByUserId: actorIds.nadiaId,
        updatedByUserId: actorIds.nadiaId,
      })
      .onConflictDoUpdate({
        target: enrollments.referenceCode,
        set: {
          cohortId: sql`excluded.cohort_id`,
          studentName: sql`excluded.student_name`,
          studentEmail: sql`excluded.student_email`,
          studentPhone: sql`excluded.student_phone`,
          experienceLevel: sql`excluded.experience_level`,
          scholarshipNote: sql`excluded.scholarship_note`,
          status: sql`excluded.status`,
          attendancePercent: sql`excluded.attendance_percent`,
          reviewNotes: sql`excluded.review_notes`,
          reviewedByUserId: sql`excluded.reviewed_by_user_id`,
          reviewedAt: sql`excluded.reviewed_at`,
          updatedByUserId: actorIds.nadiaId,
        },
      })
  }

  const sessionSpecs = [
    {
      id: 'sess-2026-01',
      cohortId: cohortIdByCode.get('COH-2026-03')!,
      sessionDate: '2026-05-09',
      startTime: '14:00',
      endTime: '16:00',
      topic: 'Oxide Weighing & Line Blend Prep',
      room: 'Kiln Studio B',
      status: 'completed' as const,
    },
    {
      id: 'sess-2026-02',
      cohortId: cohortIdByCode.get('COH-2026-03')!,
      sessionDate: '2026-05-16',
      startTime: '14:00',
      endTime: '16:00',
      topic: 'Cone 6 Glaze Loading & Firing',
      room: 'Kiln Studio B',
      status: 'scheduled' as const,
    },
    {
      id: 'sess-2026-03',
      cohortId: cohortIdByCode.get('COH-2026-01')!,
      sessionDate: '2026-06-09',
      startTime: '18:00',
      endTime: '19:30',
      topic: 'Kickoff: Token Layers & Naming',
      room: 'Studio Hall 2A',
      status: 'scheduled' as const,
    },
    {
      id: 'sess-2026-04',
      cohortId: cohortIdByCode.get('COH-2026-01')!,
      sessionDate: '2026-06-11',
      startTime: '18:00',
      endTime: '20:00',
      topic: 'Accessible Component Patterns Lab',
      room: 'Studio Hall 2A',
      status: 'scheduled' as const,
    },
    {
      id: 'sess-2026-05',
      cohortId: cohortIdByCode.get('COH-2026-02')!,
      sessionDate: '2026-06-15',
      startTime: '17:30',
      endTime: '19:00',
      topic: 'OpenAPI 3.1 Boundaries & Zod',
      room: 'Engineering Lab 3',
      status: 'scheduled' as const,
    },
    {
      id: 'sess-2026-06',
      cohortId: cohortIdByCode.get('COH-2026-00')!,
      sessionDate: '2026-03-12',
      startTime: '18:00',
      endTime: '19:30',
      topic: 'Capstone Component Critique',
      room: 'Studio Hall 2A',
      status: 'completed' as const,
    },
  ]

  await db.delete(cohortSessions).where(inArray(cohortSessions.id, sessionSpecs.map((s) => s.id)))
  await db.insert(cohortSessions).values(
    sessionSpecs.map((row) => ({
      ...row,
      createdByUserId: actorIds.claireId,
      updatedByUserId: actorIds.claireId,
    })),
  )
}

export async function seedDatabase(e2e = false) {
  if (e2e) await assertConnectedE2eTarget()
  const roleIds = await seedAuthorization()
  const adminId = await ensureUser('Carta Administrator', seedEmail, seedPassword, roleIds.get('administrator')!)
  const claireId = await ensureUser('Claire Bennett', 'claire.bennett@cohort.local', seedPassword, roleIds.get('program_coordinator')!)
  const tomasId = await ensureUser('Tomas Silva', 'tomas.silva@cohort.local', seedPassword, roleIds.get('lead_instructor')!)
  const nadiaId = await ensureUser('Nadia Farouk', 'nadia.farouk@cohort.local', seedPassword, roleIds.get('admissions_reviewer')!)
  await seedCohortStudioData({ adminId, claireId, tomasId, nadiaId })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await seedDatabase(process.argv.includes('--e2e')).finally(closeDb)
}
