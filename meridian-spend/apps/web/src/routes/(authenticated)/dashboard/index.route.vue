<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { Icon, Loader, StatusChip, type RemixIconName } from '@southneuhof/loom'
import { Button, Card, IconButton } from '@southneuhof/loom-m3-vue'
import { api } from '@/framework/api'
import { allowsPermission, identity } from '@/framework/identity'
import { departmentRoutes, purchaseRequestRoutes, vendorBillRoutes, vendorRoutes } from '@/framework/routeAccess'
import { formatCents, formatIsoDate } from '@/utils/format'
import { HIGH_VALUE_THRESHOLD_CENTS, purchaseRequestStatusOptions } from '../procurement/purchase-requests/purchaseRequests.resource'
import { vendorBillStatusOptions } from '../procurement/vendor-bills/vendorBills.resource'
import SpendBudgetChart from './SpendBudgetChart.vue'

const loadDepartments = api.collection(departmentRoutes.list.path)
const loadRequests = api.collection(purchaseRequestRoutes.list.path)
const loadBills = api.collection(vendorBillRoutes.list.path)
const loadVendors = api.collection(vendorRoutes.list.path)

type DepartmentItem = Awaited<ReturnType<typeof loadDepartments>>['data'][number]
type RequestItem = Awaited<ReturnType<typeof loadRequests>>['data'][number]
type BillItem = Awaited<ReturnType<typeof loadBills>>['data'][number]
type VendorItem = Awaited<ReturnType<typeof loadVendors>>['data'][number]

const canReadDepartments = computed(() => allowsPermission(departmentRoutes.list.access.permission))
const canReadRequests = computed(() => allowsPermission(purchaseRequestRoutes.list.access.permission))
const canReadBills = computed(() => allowsPermission(vendorBillRoutes.list.access.permission))
const canReadVendors = computed(() => allowsPermission(vendorRoutes.list.access.permission))

const departments = ref<DepartmentItem[]>([])
const requests = ref<RequestItem[]>([])
const bills = ref<BillItem[]>([])
const vendors = ref<VendorItem[]>([])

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
    const [deptRes, reqRes, billRes, vendRes] = await Promise.all([
      canReadDepartments.value ? loadDepartments(context) : Promise.resolve(null),
      canReadRequests.value ? loadRequests(context) : Promise.resolve(null),
      canReadBills.value ? loadBills(context) : Promise.resolve(null),
      canReadVendors.value ? loadVendors(context) : Promise.resolve(null),
    ])

    if (controller.signal.aborted) return

    departments.value = deptRes?.data ?? []
    requests.value = reqRes?.data ?? []
    bills.value = billRes?.data ?? []
    vendors.value = vendRes?.data ?? []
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

const activeDepartments = computed(() => departments.value.filter((dept) => dept.active))
const totalBudgetCents = computed(() => activeDepartments.value.reduce((sum, dept) => sum + dept.annualBudgetCents, 0))
const totalRemainingCents = computed(() => activeDepartments.value.reduce((sum, dept) => sum + dept.remainingBudgetCents, 0))
const totalCommittedAndSpentCents = computed(() => activeDepartments.value.reduce((sum, dept) => sum + dept.committedCents + dept.spentCents, 0))
const utilizationPercent = computed(() => (totalBudgetCents.value > 0 ? Math.round((totalCommittedAndSpentCents.value / totalBudgetCents.value) * 100) : 0))

const pendingRequests = computed(() => requests.value.filter((req) => req.status === 'submitted').sort((a, b) => a.neededByDate.localeCompare(b.neededByDate)))
const pendingApprovalCents = computed(() => pendingRequests.value.reduce((sum, req) => sum + req.totalAmountCents, 0))

const postedBills = computed(() => bills.value.filter((bill) => bill.status === 'posted'))
const postedBillsCents = computed(() => postedBills.value.reduce((sum, bill) => sum + bill.amountCents, 0))

const recentBills = computed(() => [...bills.value].sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate)))

const activeVendors = computed(() => vendors.value.filter((vend) => vend.active))
const activeVendorCategories = computed(() => new Set(activeVendors.value.map((vend) => vend.category)).size)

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

  if (canReadDepartments.value) {
    cards.push({
      key: 'budget',
      label: 'Remaining Budget',
      value: formatCents(totalRemainingCents.value),
      detail: `${utilizationPercent.value}% of ${formatCents(totalBudgetCents.value)} utilized`,
      icon: 'wallet-3',
      to: departmentRoutes.list.access.route,
    })
  }

  if (canReadRequests.value) {
    cards.push({
      key: 'approvals',
      label: 'Pending Approvals',
      value: String(pendingRequests.value.length),
      detail: pendingRequests.value.length ? `${formatCents(pendingApprovalCents.value)} awaiting review` : 'No submitted requests',
      icon: 'file-list-3',
      to: purchaseRequestRoutes.list.access.route,
    })
  }

  if (canReadBills.value) {
    cards.push({
      key: 'bills',
      label: 'Posted Bills',
      value: String(postedBills.value.length),
      detail: postedBills.value.length ? `${formatCents(postedBillsCents.value)} unpaid balance` : 'No unpaid posted bills',
      icon: 'bill',
      to: vendorBillRoutes.list.access.route,
    })
  }

  if (canReadVendors.value) {
    cards.push({
      key: 'vendors',
      label: 'Active Vendors',
      value: String(activeVendors.value.length),
      detail: `${activeVendorCategories.value} spend categories`,
      icon: 'store-2',
      to: vendorRoutes.list.access.route,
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

const visibleQueueCount = computed(() => Number(canReadRequests.value) + Number(canReadBills.value))
const queueGridClass = computed(() => (visibleQueueCount.value > 1 ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'))
</script>

<template>
  <div class="flex flex-col gap-3">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold text-on-surface">Dashboard</h1>
      <IconButton variant="standard" ariaLabel="Refresh dashboard" :disabled="loading" @click="loadDashboard">
        <Icon name="refresh" />
      </IconButton>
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

      <Card v-if="canReadDepartments && activeDepartments.length" variant="outlined" class="bg-surface-container p-4 gap-4">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base font-medium text-on-surface">Spend vs. Budget</h2>
          <RouterLink :to="departmentRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            <span>Departments</span>
            <Icon name="arrow-right-up" class="text-base" />
          </RouterLink>
        </div>
        <SpendBudgetChart :departments="activeDepartments" />
      </Card>

      <section v-if="visibleQueueCount > 0" class="grid gap-2" :class="queueGridClass">
        <Card v-if="canReadRequests" variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-medium text-on-surface">Pending Approvals</h2>
            <RouterLink :to="purchaseRequestRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <span>Purchase Requests</span>
              <Icon name="arrow-right-up" class="text-base" />
            </RouterLink>
          </div>

          <div v-if="!pendingRequests.length" class="border-t border-outline-variant pt-4 text-sm text-on-surface-variant">No requests awaiting approval.</div>

          <div v-else class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
            <RouterLink
              v-for="req in pendingRequests.slice(0, 6)"
              :key="req.id"
              :to="{ name: 'procurement-purchase-requests-detail', params: { id: req.id } }"
              class="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-surface-container-high"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-medium text-on-surface tabular-nums">{{ req.requestNumber }} · {{ req.departmentCode }}</span>
                <StatusChip :value="req.status" :options="purchaseRequestStatusOptions" />
              </div>
              <p class="text-sm text-on-surface line-clamp-1">{{ req.title }}</p>
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant tabular-nums">
                <span>
                  Needed {{ formatIsoDate(req.neededByDate) }}
                  <template v-if="req.totalAmountCents > HIGH_VALUE_THRESHOLD_CENTS"> · Controller approval required</template>
                </span>
                <span class="font-medium text-on-surface">{{ formatCents(req.totalAmountCents) }}</span>
              </div>
            </RouterLink>
          </div>
        </Card>

        <Card v-if="canReadBills" variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-medium text-on-surface">Recent Vendor Bills</h2>
            <RouterLink :to="vendorBillRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <span>Vendor Bills</span>
              <Icon name="arrow-right-up" class="text-base" />
            </RouterLink>
          </div>

          <div v-if="!recentBills.length" class="border-t border-outline-variant pt-4 text-sm text-on-surface-variant">No vendor bills recorded.</div>

          <div v-else class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
            <RouterLink
              v-for="bill in recentBills.slice(0, 6)"
              :key="bill.id"
              :to="{ name: 'procurement-vendor-bills-detail', params: { id: bill.id } }"
              class="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-surface-container-high"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-medium text-on-surface tabular-nums">{{ bill.billNumber }} · {{ bill.vendorName }}</span>
                <StatusChip :value="bill.status" :options="vendorBillStatusOptions" />
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant tabular-nums">
                <span>{{ bill.departmentCode }} · Due {{ formatIsoDate(bill.dueDate) }}</span>
                <span class="font-medium text-on-surface">{{ formatCents(bill.amountCents) }}</span>
              </div>
            </RouterLink>
          </div>
        </Card>
      </section>
    </template>
  </div>
</template>
