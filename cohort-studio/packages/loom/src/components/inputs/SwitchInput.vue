<script setup lang="ts">
import type { PropType } from 'vue'
import { Switch as M3Switch } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { commonProps, type TouchValidationEvents } from './commonprops'
import { fieldAttrs, nativeAttrs } from './fieldAttrs'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  onToggle: { type: Function as PropType<(value: boolean) => void>, default: () => {} },
  onActive: { type: Function, default: () => {} },
  onDeactive: { type: Function, default: () => {} },
  description: { type: String, default: '' },
  ...commonProps,
})
const emit = defineEmits<TouchValidationEvents>()
const modelValue = defineModel<boolean>({ default: false })

function setChecked(next: boolean) {
  if (props.disabled) return
  modelValue.value = next
  props.onToggle(next)
  ;(next ? props.onActive : props.onDeactive)()
}
</script>

<template>
  <BaseInput v-bind="fieldAttrs(props, $attrs)" v-slot="{ controlBindings }" @validation:touch="emit('validation:touch')">
    <div class="flex items-center gap-2">
      <M3Switch v-bind="nativeAttrs($attrs, controlBindings)" :model-value="modelValue"
        :label="props.label ? undefined : props.description" @update:model-value="setChecked" />
      <span v-if="props.label && props.description" class="text-sm text-on-surface-variant">{{ props.description }}</span>
    </div>
  </BaseInput>
</template>
