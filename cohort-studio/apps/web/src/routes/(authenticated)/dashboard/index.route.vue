<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { Icon, Loader, StatusChip, type RemixIconName } from '@southneuhof/loom'
import { Button, Card, IconButton } from '@southneuhof/loom-m3-vue'
import { api } from '@/framework/api'
import { allowsPermission, identity } from '@/framework/identity'
import { cohortRoutes, courseRoutes, enrollmentRoutes, sessionRoutes } from '@/framework/routeAccess'
import { formatDate, formatDateTime, formatTimeRange } from '@/utils/format'
import { enrollmentStatusOptions, experienceLevelLabels } from '../admissions/enrollments/enrollments.resource'
import { cohortStatusOptions } from '../curriculum/cohorts/cohorts.resource'
import { sessionStatusOptions } from '../curriculum/sessions/sessions.resource'

const loadCourses = api.collection(courseRoutes.list.path)
const loadCohorts = api.collection(cohortRoutes.list.path)
const loadEnrollments = api.collection(enrollmentRoutes.list.path)
const loadSessions = api.collection(sessionRoutes.list.path)

type CourseItem = Awaited<ReturnType<typeof loadCourses>>['data'][number]
type CohortItem = Awaited<ReturnType<typeof loadCohorts>>['data'][number]
type EnrollmentItem = Awaited<ReturnType<typeof loadEnrollments>>['data'][number]
type SessionItem = Awaited<ReturnType<typeof loadSessions>>['data'][number]

const canReadCourses = computed(() => allowsPermission(courseRoutes.list.access.permission))
const canReadCohorts = computed(() => allowsPermission(cohortRoutes.list.access.permission))
const canReadEnrollments = computed(() => allowsPermission(enrollmentRoutes.list.access.permission))
const canReadSessions = computed(() => allowsPermission(sessionRoutes.list.access.permission))

const courses = ref<CourseItem[]>([])
const cohorts = ref<CohortItem[]>([])
const enrollments = ref<EnrollmentItem[]>([])
const sessions = ref<SessionItem[]>([])

const loading = ref(true)
const loadedOnce = ref(false)
const loadError = ref<string | null>(null)

let activeController: AbortController | null = null

async function loadDashboard() {
  activeController?.abort()
  const controller = new AbortController()
  activeController = controller
  loading.value = true
  loadError.value = null

  const context = { query: { pageSize: 100 }, signal: controller.signal }

  try {
    const [courseRes, cohortRes, enrollmentRes, sessionRes] = await Promise.all([
      canReadCourses.value ? loadCourses(context) : Promise.resolve(null),
      canReadCohorts.value ? loadCohorts(context) : Promise.resolve(null),
      canReadEnrollments.value ? loadEnrollments(context) : Promise.resolve(null),
      canReadSessions.value ? loadSessions(context) : Promise.resolve(null),
    ])

    if (controller.signal.aborted) return

    courses.value = courseRes?.data ?? []
    cohorts.value = cohortRes?.data ?? []
    enrollments.value = enrollmentRes?.data ?? []
    sessions.value = sessionRes?.data ?? []
    loadedOnce.value = true
  } catch (error) {
    if (controller.signal.aborted) return
    loadError.value = error instanceof Error ? error.message : 'Unable to load dashboard data.'
  } finally {
    if (!controller.signal.aborted) {
      loading.value = false
    }
  }
}

watch(
  () => identity.value?.userId,
  () => {
    void loadDashboard()
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  activeController?.abort()
})

const publishedCourses = computed(() => courses.value.filter((course) => course.published))
const draftCourseCount = computed(() => courses.value.length - publishedCourses.value.length)

const openCohorts = computed(() => cohorts.value.filter((cohort) => cohort.status === 'open'))
const activeCohorts = computed(() => cohorts.value.filter((cohort) => cohort.status !== 'completed').sort((a, b) => a.startDate.localeCompare(b.startDate)))
const openSeatsRemaining = computed(() => openCohorts.value.reduce((sum, cohort) => sum + cohort.seatsRemaining, 0))

const pendingEnrollments = computed(() => enrollments.value.filter((enrollment) => enrollment.status === 'pending').sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
const waitlistedCount = computed(() => enrollments.value.filter((enrollment) => enrollment.status === 'waitlisted').length)

const upcomingSessions = computed(() =>
  sessions.value.filter((session) => session.status === 'scheduled').sort((a, b) => `${a.sessionDate} ${a.startTime}`.localeCompare(`${b.sessionDate} ${b.startTime}`))
)

interface KpiCard {
  key: string
  label: string
  value: string
  detail: string
  icon: RemixIconName
  to: RouteLocationRaw
}

const kpiCards = computed<KpiCard[]>(() => {
  const cards: KpiCard[] = []

  if (canReadCourses.value) {
    cards.push({
      key: 'courses',
      label: 'Published Courses',
      value: String(publishedCourses.value.length),
      detail: draftCourseCount.value > 0 ? `${draftCourseCount.value} draft` : `${courses.value.length} total courses`,
      icon: 'book-open',
      to: courseRoutes.list.access.route,
    })
  }

  if (canReadCohorts.value) {
    cards.push({
      key: 'cohorts',
      label: 'Open Cohorts',
      value: String(openCohorts.value.length),
      detail: `${openSeatsRemaining.value} seats available`,
      icon: 'group',
      to: cohortRoutes.list.access.route,
    })
  }

  if (canReadEnrollments.value) {
    cards.push({
      key: 'enrollments',
      label: 'Pending Applications',
      value: String(pendingEnrollments.value.length),
      detail: waitlistedCount.value > 0 ? `${waitlistedCount.value} waitlisted` : 'No waitlisted applicants',
      icon: 'file-list',
      to: enrollmentRoutes.list.access.route,
    })
  }

  if (canReadSessions.value) {
    const nextSession = upcomingSessions.value[0]
    cards.push({
      key: 'sessions',
      label: 'Upcoming Sessions',
      value: String(upcomingSessions.value.length),
      detail: nextSession ? `Next ${formatDate(nextSession.sessionDate)}` : 'None scheduled',
      icon: 'calendar-event',
      to: sessionRoutes.list.access.route,
    })
  }

  return cards
})

const kpiGridClass = computed(() => {
  const count = kpiCards.value.length
  if (count <= 1) return 'grid-cols-1'
  if (count === 2) return 'grid-cols-1 sm:grid-cols-2'
  if (count === 3) return 'grid-cols-1 sm:grid-cols-3'
  return 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
})

const visibleQueueCount = computed(() => Number(canReadEnrollments.value) + Number(canReadSessions.value))
const queueGridClass = computed(() => (visibleQueueCount.value > 1 ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'))

function seatFillPercent(cohort: CohortItem): number {
  if (cohort.capacity <= 0) return 0
  return Math.min(100, Math.round((cohort.confirmedCount / cohort.capacity) * 100))
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold text-on-surface">Dashboard</h1>
      <div class="flex items-center gap-2">
        <RouterLink v-slot="{ href, navigate }" custom :to="{ name: 'apply' }">
          <Button as="a" variant="outlined" v-bind="{ href }" @click="navigate">
            Public Form
            <template #trailing><Icon name="arrow-right-up" /></template>
          </Button>
        </RouterLink>
        <IconButton variant="standard" ariaLabel="Refresh dashboard" :disabled="loading" @click="loadDashboard">
          <Icon name="refresh" />
        </IconButton>
      </div>
    </header>

    <div v-if="loading && !loadedOnce" class="flex justify-center py-12">
      <Loader />
    </div>

    <Card v-else-if="loadError && !loadedOnce" variant="outlined" class="bg-surface-container p-6 gap-2">
      <div class="text-sm text-error">{{ loadError }}</div>
      <div>
        <Button variant="outlined" @click="loadDashboard">Retry</Button>
      </div>
    </Card>

    <template v-else>
      <Card v-if="loadError" variant="outlined" class="bg-surface-container p-4 gap-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm text-error">{{ loadError }}</span>
          <Button variant="outlined" @click="loadDashboard">Retry</Button>
        </div>
      </Card>

      <section v-if="kpiCards.length" class="grid gap-2" :class="kpiGridClass">
        <RouterLink v-for="card in kpiCards" :key="card.key" :to="card.to" class="group block rounded-xl focus-visible:outline-2 focus-visible:outline-primary">
          <Card variant="outlined" class="bg-surface-container p-4 gap-2 h-full transition-colors group-hover:bg-surface-container-high">
            <div class="flex items-center justify-between gap-2 text-on-surface-variant">
              <span class="text-sm font-medium">{{ card.label }}</span>
              <Icon :name="card.icon" class="text-base" />
            </div>
            <div class="text-2xl font-semibold text-on-surface tabular-nums">{{ card.value }}</div>
            <div class="text-xs text-on-surface-variant tabular-nums">{{ card.detail }}</div>
          </Card>
        </RouterLink>
      </section>

      <section v-if="visibleQueueCount > 0" class="grid gap-2" :class="queueGridClass">
        <Card v-if="canReadEnrollments" variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-medium text-on-surface">Pending Applications</h2>
            <RouterLink :to="enrollmentRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <span>Enrollments</span>
              <Icon name="arrow-right-up" class="text-base" />
            </RouterLink>
          </div>

          <div v-if="!pendingEnrollments.length" class="border-t border-outline-variant pt-4 text-sm text-on-surface-variant">No pending applications to review.</div>

          <div v-else class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
            <RouterLink
              v-for="enrollment in pendingEnrollments.slice(0, 5)"
              :key="enrollment.id"
              :to="{ name: 'admissions-enrollments-detail', params: { id: enrollment.id } }"
              class="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-surface-container-high"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-medium text-on-surface tabular-nums">{{ enrollment.referenceCode }} · {{ enrollment.studentName }}</span>
                <StatusChip :value="enrollment.status" :options="enrollmentStatusOptions" />
              </div>
              <div class="text-sm text-on-surface truncate">{{ enrollment.cohortCode }} · {{ enrollment.courseTitle }}</div>
              <div class="text-xs text-on-surface-variant tabular-nums">
                {{ experienceLevelLabels[enrollment.experienceLevel] }} · {{ enrollment.cohortSeatsRemaining }} seats left · {{ formatDateTime(enrollment.createdAt) }}
              </div>
            </RouterLink>
          </div>
        </Card>

        <Card v-if="canReadSessions" variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-medium text-on-surface">Upcoming Sessions</h2>
            <RouterLink :to="sessionRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <span>Sessions</span>
              <Icon name="arrow-right-up" class="text-base" />
            </RouterLink>
          </div>

          <div v-if="!upcomingSessions.length" class="border-t border-outline-variant pt-4 text-sm text-on-surface-variant">No upcoming sessions scheduled.</div>

          <div v-else class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
            <RouterLink
              v-for="session in upcomingSessions.slice(0, 5)"
              :key="session.id"
              :to="{ name: 'curriculum-sessions-detail', params: { id: session.id } }"
              class="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-surface-container-high"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-medium text-on-surface truncate">{{ session.topic }}</span>
                <StatusChip :value="session.status" :options="sessionStatusOptions" />
              </div>
              <div class="text-xs text-on-surface-variant tabular-nums">{{ formatDate(session.sessionDate) }} · {{ formatTimeRange(session.startTime, session.endTime) }} · {{ session.room }}</div>
              <div class="text-xs text-on-surface-variant truncate">{{ session.cohortCode }} · {{ session.courseTitle }}</div>
            </RouterLink>
          </div>
        </Card>
      </section>

      <Card v-if="canReadCohorts" variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base font-medium text-on-surface">Active Cohorts</h2>
          <RouterLink :to="cohortRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            <span>All Cohorts</span>
            <Icon name="arrow-right-up" class="text-base" />
          </RouterLink>
        </div>

        <div v-if="!activeCohorts.length" class="border-t border-outline-variant pt-4 text-sm text-on-surface-variant">No active cohorts scheduled.</div>

        <div v-else class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
          <RouterLink
            v-for="cohort in activeCohorts"
            :key="cohort.id"
            :to="{ name: 'curriculum-cohorts-detail', params: { id: cohort.id } }"
            class="grid grid-cols-1 gap-2 px-4 py-3 transition-colors hover:bg-surface-container-high sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto] sm:items-center sm:gap-4"
          >
            <div class="min-w-0">
              <div class="text-sm font-medium text-on-surface tabular-nums truncate">{{ cohort.code }} · {{ cohort.courseTitle }}</div>
              <div class="text-xs text-on-surface-variant truncate">{{ cohort.instructorName }} · {{ cohort.scheduleSummary }}</div>
            </div>
            <div class="text-xs text-on-surface-variant tabular-nums sm:text-sm">Starts {{ formatDate(cohort.startDate) }}</div>
            <div class="flex flex-col gap-1">
              <div class="flex items-center justify-between text-xs text-on-surface-variant tabular-nums">
                <span>{{ cohort.confirmedCount }} / {{ cohort.capacity }} seats</span>
                <span>{{ cohort.seatsRemaining }} left</span>
              </div>
              <div class="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
                <div class="h-full rounded-full" :class="cohort.seatsRemaining === 0 ? 'bg-error' : 'bg-primary'" :style="{ width: `${seatFillPercent(cohort)}%` }" />
              </div>
            </div>
            <div class="sm:justify-self-end">
              <StatusChip :value="cohort.status" :options="cohortStatusOptions" />
            </div>
          </RouterLink>
        </div>
      </Card>
    </template>
  </div>
</template>
