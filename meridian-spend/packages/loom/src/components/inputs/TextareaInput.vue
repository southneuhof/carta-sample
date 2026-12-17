<script setup lang="ts">
import { Textarea } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { fieldAttrs, nativeAttrs } from './fieldAttrs'
import { commonProps, type ValidationEvents } from './commonprops'

defineOptions({ inheritAttrs: false })
const props = defineProps({ placeholder: { type: String, default: '' }, rows: { type: Number, default: 3 }, ...commonProps })
defineSlots<{ trailing?: () => unknown }>()
const modelValue = defineModel<string | undefined>()
const emit = defineEmits<ValidationEvents>()
</script>

<template>
  <BaseInput v-bind="fieldAttrs(props, $attrs)" v-slot="{ controlBindings }" @validation:touch="emit('validation:touch')">
    <Textarea v-bind="nativeAttrs($attrs, controlBindings)" :model-value="modelValue ?? ''" :rows="rows"
      :placeholder="placeholder" :error="Boolean(error)" @update:model-value="modelValue = $event">
      <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
    </Textarea>
  </BaseInput>
</template>
