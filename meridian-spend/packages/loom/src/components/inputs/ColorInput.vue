<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'
import { IconButton, Popover, PopoverContent, PopoverTrigger } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import BaseInput from './BaseInput.vue'
import { commonProps, type TouchValidationEvents } from './commonprops'
import { fieldAttrs, nativeAttrs } from './fieldAttrs'

type PresetColor = { id: string; label?: string; value: string }
defineOptions({ inheritAttrs: false })
const props = defineProps({
  presetColors: { type: Array as PropType<PresetColor[]>, default: () => [] },
  placeholder: { type: String, default: 'Select color' },
  ...commonProps,
})
const emit = defineEmits<TouchValidationEvents>()
const model = defineModel<string>({ default: '' })

const clamp = (n: number) => Math.min(100, Math.max(0, n))
const toHexAlpha = (n: number) => Math.round(clamp(n) / 100 * 255).toString(16).padStart(2, '0').toUpperCase()
const normalizeHex = (v: string) => { const h = v.trim().toUpperCase(); return /^#[0-9A-F]{6}$/.test(h) ? `${h}FF` : /^#[0-9A-F]{8}$/.test(h) ? h : '' }

const color = computed(() => normalizeHex(model.value))
const rgb = computed(() => color.value.slice(0, 7) || '#FFFFFF')
const alpha = computed(() => color.value.slice(7) || 'FF')
const opacity = computed(() => Math.round(Number.parseInt(alpha.value || 'FF', 16) / 255 * 100))
const hexText = ref('')
const alphaText = ref('')

const resetDraft = () => { hexText.value = rgb.value.slice(1); alphaText.value = String(opacity.value) }
watch(color, resetDraft, { immediate: true })

const commit = (value: string) => { model.value = value; resetDraft(); emit('validation:touch') }
const setHex = () => hexText.value.length === 6 ? commit(`#${hexText.value}${alpha.value}`) : resetDraft()
const setAlpha = () => alphaText.value ? commit(`${rgb.value}${toHexAlpha(Number(alphaText.value))}`) : resetDraft()
const val = (event: Event) => (event.target as HTMLInputElement).value
</script>

<template>
  <BaseInput v-bind="fieldAttrs(props, $attrs)" v-slot="{ controlBindings }">
    <Popover>
      <PopoverTrigger as-child>
        <button v-bind="nativeAttrs($attrs, controlBindings)" type="button"
          class="flex min-h-14 w-full items-center gap-3 rounded-m3-xs border border-outline px-4 text-start disabled:opacity-50">
          <span class="swatch size-7 rounded-md border border-outline-variant"><span :style="{ backgroundColor: color || rgb }" /></span>
          <span class="flex-1 truncate">{{ color ? rgb.slice(1) : placeholder }}</span>
          <span>{{ opacity }}%</span><Icon name="arrow-down-s" size="sm" />
        </button>
      </PopoverTrigger>
      <PopoverContent v-if="!disabled" align="start" :side-offset="4" class="w-72 max-w-[calc(100vw-32px)] space-y-3">
        <label class="flex items-center justify-between gap-3">
          <span>Color</span>
          <input type="color" :value="rgb" class="h-9 w-20 cursor-pointer" @input="commit(`${val($event).toUpperCase()}${alpha}`)" />
        </label>
        <label class="flex items-center gap-3">
          <span>Opacity</span>
          <input type="range" min="0" max="100" :value="opacity" class="min-w-0 flex-1" @input="commit(`${rgb}${toHexAlpha(Number(val($event)))}`)" />
        </label>
        <div class="flex items-center gap-2">
          <label class="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-outline px-2 py-1">
            <span>Hex</span>
            <input :value="hexText" class="min-w-0 w-full bg-transparent"
              @input="(e) => { hexText = val(e).replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase(); (e.target as HTMLInputElement).value = hexText }"
              @blur="setHex" @keydown.enter.prevent="setHex" />
          </label>
          <label class="flex items-center rounded-md border border-outline px-2 py-1">
            <input :value="alphaText" inputmode="numeric" aria-label="Opacity percentage" class="w-9 bg-transparent text-right"
              @input="(e) => { const d = val(e).replace(/\D/g, ''); alphaText = d ? String(clamp(Number(d))) : ''; (e.target as HTMLInputElement).value = alphaText }"
              @blur="setAlpha" @keydown.enter.prevent="setAlpha" />%
          </label>
          <IconButton v-if="color" variant="standard" ariaLabel="Clear color" type="button" @click="commit('')"><Icon name="close" size="sm" /></IconButton>
        </div>
        <div v-if="presetColors.length" class="grid grid-cols-5 gap-2" role="group" aria-label="Preset colors">
          <button v-for="preset in presetColors" :key="preset.id" type="button" :aria-label="preset.label || preset.id"
            :aria-pressed="color === normalizeHex(preset.value)"
            class="swatch h-9 rounded-md border border-outline-variant aria-pressed:ring-2 aria-pressed:ring-primary"
            @click="normalizeHex(preset.value) && commit(normalizeHex(preset.value))">
            <span :style="{ backgroundColor: normalizeHex(preset.value) }" />
          </button>
        </div>
      </PopoverContent>
    </Popover>
  </BaseInput>
</template>

<style scoped>
.swatch { overflow: hidden; background: conic-gradient(#ddd 25%, white 0 50%, #ddd 0 75%, white 0) 0 0 / 10px 10px; }
.swatch > span { display: block; height: 100%; }
</style>
