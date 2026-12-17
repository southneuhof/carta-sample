<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'
import { Chip } from '@southneuhof/loom-m3-vue'
import Icon, { type RemixIconName } from '../base/Icon.vue'
import BaseInput from './BaseInput.vue'
import TextInput from './TextInput.vue'
import { commonProps } from './commonprops'
import { fieldAttrs, nativeAttrs } from './fieldAttrs'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  prefix: { type: String, default: '' }, suffix: { type: String, default: '' }, icon: { type: String as PropType<RemixIconName>, default: undefined },
  placeholder: { type: String, default: '' }, separator: { type: String, default: ',' },
  validator: { type: Function, default: () => true },
  ...commonProps,
})
const modelValue = defineModel<string[]>()
const tags = computed(() => modelValue.value ?? [])
const inputValue = ref('')

watch(inputValue, (input) => {
  if (!props.separator || !input.endsWith(props.separator)) return
  const value = input.slice(0, -props.separator.length)
  if (!props.validator(value)) return
  if (!tags.value.includes(value)) modelValue.value = [...tags.value, value]
  inputValue.value = ''
})
</script>

<template>
  <BaseInput v-bind="fieldAttrs(props, $attrs)" v-slot="{ controlBindings }">
    <div class="flex flex-col gap-4">
      <div class="flex flex-row flex-wrap gap-2">
        <template v-if="tags.length">
          <Chip v-for="(item, index) in tags" :key="item" variant="input" removable :disabled="props.disabled"
            @remove="modelValue = tags.filter((_, i) => i !== index)">
            {{ item }}<template #remove-icon><Icon name="close" size="sm" /></template>
          </Chip>
        </template>
        <div v-else class="h-[25px] max-h-[25px] min-h-[25px] text-muted">No items added yet</div>
      </div>
      <TextInput v-bind="{ ...nativeAttrs($attrs), prefix, suffix, icon, ...controlBindings }"
        :placeholder="placeholder || `Use ${separator} to separate items`"
        :model-value="inputValue" @update:model-value="(value) => (inputValue = String(value))" />
    </div>
  </BaseInput>
</template>
