import { afterAll, expect, it } from 'vitest'
import { eq, inArray } from 'drizzle-orm'
import { app } from '../app'
import { getDb } from '../db'
import { cohorts } from '../routes/(authenticated)/cohorts/schema'
import { courses, syllabusModules } from '../routes/(authenticated)/courses/schema'
import { enrollments } from '../routes/(authenticated)/enrollments/schema'
import { closeTestDb, createSystemSession, testId } from '../testing/session'

afterAll(closeTestDb)

function jsonRequest(path: string, method: string, body: unknown, cookie?: string) {
  return app.request(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  })
}

it('persists syllabus module reorder and rejects incomplete module sets', async () => {
  const db = getDb()
  const session = await createSystemSession(['read-courses', 'write-courses'], 'syllabus')
  const courseCode = testId('CRS').slice(0, 24)
  let courseId = ''

  try {
    const createCourseRes = await jsonRequest(
      '/courses/create',
      'POST',
      {
        code: courseCode,
        title: 'Workshop Architecture',
        category: 'design',
        level: 'intermediate',
        tuitionCents: 45000,
        durationWeeks: 4,
        tags: ['studio'],
        coverTone: 'plum',
        summary: 'Structured studio syllabus.',
        published: true,
      },
      session.cookie,
    )
    expect(createCourseRes.status).toBe(201)
    const createdCourse = (await createCourseRes.json()) as { data: { id: string } }
    courseId = createdCourse.data.id

    const modIds: string[] = []
    for (const title of ['Foundations', 'Critique', 'Capstone']) {
      const modRes = await jsonRequest(
        `/courses/${courseId}/modules`,
        'POST',
        { title, durationMinutes: 60, summary: `${title} summary` },
        session.cookie,
      )
      expect(modRes.status).toBe(201)
      const modBody = (await modRes.json()) as { data: { id: string } }
      modIds.push(modBody.data.id)
    }

    const partialRes = await jsonRequest(
      `/courses/${courseId}/modules/reorder`,
      'POST',
      { moduleIds: [modIds[0]!] },
      session.cookie,
    )
    expect(partialRes.status).toBe(409)

    const reversed = [modIds[2]!, modIds[0]!, modIds[1]!]
    const reorderRes = await jsonRequest(
      `/courses/${courseId}/modules/reorder`,
      'POST',
      { moduleIds: reversed },
      session.cookie,
    )
    expect(reorderRes.status).toBe(200)
    const reorderedBody = (await reorderRes.json()) as { data: Array<{ id: string; sortOrder: number }> }
    expect(reorderedBody.data.map((m) => m.id)).toEqual(reversed)
    expect(reorderedBody.data.map((m) => m.sortOrder)).toEqual([0, 1, 2])

    const listRes = await app.request(`/courses/${courseId}/modules`, { headers: { Cookie: session.cookie } })
    expect(listRes.status).toBe(200)
    const listed = (await listRes.json()) as { data: Array<{ id: string; title: string; sortOrder: number }> }
    expect(listed.data.map((m) => m.title)).toEqual(['Capstone', 'Foundations', 'Critique'])
  } finally {
    if (courseId) {
      await db.delete(syllabusModules).where(eq(syllabusModules.courseId, courseId))
      await db.delete(courses).where(eq(courses.id, courseId))
    }
  }
}, 60_000)

it('lists public open cohorts, accepts public enrollment, enforces seat capacity on confirm, and exports filtered CSV', async () => {
  const db = getDb()
  const staff = await createSystemSession(
    ['read-courses', 'write-courses', 'read-cohorts', 'write-cohorts', 'read-enrollments', 'review-enrollments', 'export-enrollments'],
    'admissions',
  )
  const courseCode = testId('CRS').slice(0, 24)
  const openCohortCode = testId('COH-O').slice(0, 24)
  const closedCohortCode = testId('COH-C').slice(0, 24)

  let courseId = ''
  const createdCohortIds: string[] = []
  const createdEnrollmentIds: string[] = []

  try {
    const courseRes = await jsonRequest(
      '/courses/create',
      'POST',
      {
        code: courseCode,
        title: 'API Reliability Studio',
        category: 'engineering',
        level: 'advanced',
        tuitionCents: 72000,
        durationWeeks: 6,
        tags: ['api', 'postgres'],
        coverTone: 'indigo',
        summary: 'Transactional patterns for backend teams.',
        published: true,
      },
      staff.cookie,
    )
    expect(courseRes.status).toBe(201)
    courseId = ((await courseRes.json()) as { data: { id: string } }).data.id

    const openCohortRes = await jsonRequest(
      '/cohorts/create',
      'POST',
      {
        code: openCohortCode,
        courseId,
        instructorUserId: staff.userId,
        startDate: '2026-07-01',
        endDate: '2026-08-12',
        scheduleSummary: 'Tue & Thu, 5:00 PM UTC',
        capacity: 1,
        registrationOpen: true,
        status: 'open',
      },
      staff.cookie,
    )
    expect(openCohortRes.status).toBe(201)
    const openCohortId = ((await openCohortRes.json()) as { data: { id: string } }).data.id
    createdCohortIds.push(openCohortId)

    const closedCohortRes = await jsonRequest(
      '/cohorts/create',
      'POST',
      {
        code: closedCohortCode,
        courseId,
        instructorUserId: staff.userId,
        startDate: '2026-09-01',
        endDate: '2026-10-12',
        scheduleSummary: 'Wed, 5:00 PM UTC',
        capacity: 10,
        registrationOpen: false,
        status: 'planned',
      },
      staff.cookie,
    )
    expect(closedCohortRes.status).toBe(201)
    const closedCohortId = ((await closedCohortRes.json()) as { data: { id: string } }).data.id
    createdCohortIds.push(closedCohortId)

    const publicListRes = await app.request('/public/cohorts')
    expect(publicListRes.status).toBe(200)
    const publicList = (await publicListRes.json()) as { data: Array<{ id: string; seatsRemaining: number }> }
    expect(publicList.data.some((c) => c.id === openCohortId && c.seatsRemaining === 1)).toBe(true)
    expect(publicList.data.some((c) => c.id === closedCohortId)).toBe(false)

    const closedSubmitRes = await jsonRequest('/public/enrollments', 'POST', {
      cohortId: closedCohortId,
      studentName: 'Blocked Applicant',
      studentEmail: 'blocked@studio.example',
      experienceLevel: 'beginner',
    })
    expect(closedSubmitRes.status).toBe(409)

    const firstApplyRes = await jsonRequest('/public/enrollments', 'POST', {
      cohortId: openCohortId,
      studentName: 'Elena Costa',
      studentEmail: 'elena.costa@studio.example',
      studentPhone: '+1-555-0101',
      experienceLevel: 'advanced',
    })
    expect(firstApplyRes.status).toBe(201)
    const firstReceipt = (await firstApplyRes.json()) as { data: { referenceCode: string; status: string; cohortCode: string; courseTitle: string } }
    expect(firstReceipt.data.referenceCode).toMatch(/^ENR-/)
    expect(firstReceipt.data.status).toBe('pending')
    expect(firstReceipt.data.cohortCode).toBe(openCohortCode)

    const secondApplyRes = await jsonRequest('/public/enrollments', 'POST', {
      cohortId: openCohortId,
      studentName: 'Tariq Hassan',
      studentEmail: 'tariq.hassan@studio.example',
      experienceLevel: 'intermediate',
    })
    expect(secondApplyRes.status).toBe(201)
    const secondReceipt = (await secondApplyRes.json()) as { data: { referenceCode: string } }

    const listEnrollmentsRes = await app.request(`/enrollments/list?cohortId=${openCohortId}`, {
      headers: { Cookie: staff.cookie },
    })
    expect(listEnrollmentsRes.status).toBe(200)
    const listedEnrollments = (await listEnrollmentsRes.json()) as { data: Array<{ id: string; referenceCode: string }> }
    const firstEnrollment = listedEnrollments.data.find((e) => e.referenceCode === firstReceipt.data.referenceCode)!
    const secondEnrollment = listedEnrollments.data.find((e) => e.referenceCode === secondReceipt.data.referenceCode)!
    createdEnrollmentIds.push(firstEnrollment.id, secondEnrollment.id)

    const confirmFirstRes = await jsonRequest(
      `/enrollments/${firstEnrollment.id}/status`,
      'POST',
      { action: 'confirm', reviewNotes: 'Approved for first seat.' },
      staff.cookie,
    )
    expect(confirmFirstRes.status).toBe(200)
    const confirmedFirst = (await confirmFirstRes.json()) as { data: { status: string; cohortSeatsRemaining: number } }
    expect(confirmedFirst.data.status).toBe('confirmed')
    expect(confirmedFirst.data.cohortSeatsRemaining).toBe(0)

    const confirmSecondRes = await jsonRequest(
      `/enrollments/${secondEnrollment.id}/status`,
      'POST',
      { action: 'confirm' },
      staff.cookie,
    )
    expect(confirmSecondRes.status).toBe(409)

    const waitlistSecondRes = await jsonRequest(
      `/enrollments/${secondEnrollment.id}/status`,
      'POST',
      { action: 'waitlist', reviewNotes: 'Cohort full; waitlisted.' },
      staff.cookie,
    )
    expect(waitlistSecondRes.status).toBe(200)
    expect(((await waitlistSecondRes.json()) as { data: { status: string } }).data.status).toBe('waitlisted')

    const csvRes = await app.request(`/enrollments/export?cohortId=${openCohortId}&status=confirmed`, {
      headers: { Cookie: staff.cookie },
    })
    expect(csvRes.status).toBe(200)
    expect(csvRes.headers.get('content-type')).toContain('text/csv')
    const csvText = await csvRes.text()
    expect(csvText).toContain('Reference Code,Student Name')
    expect(csvText).toContain('Elena Costa')
    expect(csvText).not.toContain('Tariq Hassan')
  } finally {
    if (createdEnrollmentIds.length > 0) {
      await db.delete(enrollments).where(inArray(enrollments.id, createdEnrollmentIds))
    }
    if (createdCohortIds.length > 0) {
      await db.delete(cohorts).where(inArray(cohorts.id, createdCohortIds))
    }
    if (courseId) {
      await db.delete(courses).where(eq(courses.id, courseId))
    }
  }
}, 60_000)
