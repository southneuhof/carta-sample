<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, Tooltip } from 'chart.js'
import { useColorPreference } from '@/stores/colorpreference'
import { formatCents } from '@/utils/format'

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend)

export interface DepartmentBudgetPoint {
  code: string
  name: string
  annualBudgetCents: number
  committedCents: number
  spentCents: number
}

const props = defineProps<{
  departments: readonly DepartmentBudgetPoint[]
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const colorPreference = useColorPreference()
let chartInstance: Chart<'bar'> | null = null

function readToken(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

function formatAxisDollars(value: string | number): string {
  const num = Number(value)
  if (!Number.isFinite(num)) return '$0'
  if (Math.abs(num) >= 1000) return `$${Math.round(num / 1000)}k`
  return `$${Math.round(num)}`
}

function destroyChart() {
  if (chartInstance) {
    chartInstance.destroy()
    chartInstance = null
  }
}

function renderChart() {
  destroyChart()
  const canvas = canvasRef.value
  if (!canvas || !props.departments.length) return

  const primary = readToken('--md-sys-color-primary', '#355ca8')
  const tertiary = readToken('--md-sys-color-tertiary', '#6b5778')
  const budgetTrack = readToken('--md-sys-color-outline-variant', '#c4c6d0')
  const onSurface = readToken('--md-sys-color-on-surface', '#1a1b20')
  const onSurfaceVariant = readToken('--md-sys-color-on-surface-variant', '#44474f')
  const surfaceContainerHighest = readToken('--md-sys-color-surface-container-highest', '#e2e2e9')

  const labels = props.departments.map((d) => d.code)
  const spentDollars = props.departments.map((d) => d.spentCents / 100)
  const committedDollars = props.departments.map((d) => d.committedCents / 100)
  const budgetDollars = props.departments.map((d) => d.annualBudgetCents / 100)

  chartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Spent',
          data: spentDollars,
          backgroundColor: primary,
          borderRadius: 4,
          stack: 'actual',
          barPercentage: 0.72,
          categoryPercentage: 0.68,
        },
        {
          label: 'Committed',
          data: committedDollars,
          backgroundColor: tertiary,
          borderRadius: 4,
          stack: 'actual',
          barPercentage: 0.72,
          categoryPercentage: 0.68,
        },
        {
          label: 'Annual Budget',
          data: budgetDollars,
          backgroundColor: budgetTrack,
          borderRadius: 4,
          stack: 'budget',
          barPercentage: 0.72,
          categoryPercentage: 0.68,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'start',
          labels: {
            color: onSurfaceVariant,
            boxWidth: 10,
            boxHeight: 10,
            usePointStyle: true,
            pointStyle: 'rectRounded',
            padding: 16,
          },
        },
        tooltip: {
          backgroundColor: surfaceContainerHighest,
          titleColor: onSurface,
          bodyColor: onSurface,
          borderColor: budgetTrack,
          borderWidth: 1,
          padding: 10,
          callbacks: {
            title: (items) => {
              const index = items[0]?.dataIndex ?? -1
              const dept = props.departments[index]
              return dept ? `${dept.code} - ${dept.name}` : ''
            },
            label: (ctx) => {
              const cents = Math.round(Number(ctx.raw ?? 0) * 100)
              return ` ${ctx.dataset.label}: ${formatCents(cents)}`
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: onSurfaceVariant },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: budgetTrack },
          ticks: {
            color: onSurfaceVariant,
            maxTicksLimit: 5,
            callback: (val) => formatAxisDollars(val),
          },
        },
      },
    },
  })
}

onMounted(() => {
  void nextTick(renderChart)
})

watch(
  [() => props.departments, () => colorPreference.value],
  () => {
    void nextTick(renderChart)
  },
  { deep: true }
)

onBeforeUnmount(destroyChart)
</script>

<template>
  <div class="relative h-64 w-full">
    <canvas ref="canvasRef" aria-label="Department spend versus annual budget chart" role="img" />
  </div>
</template>
