import { defineAsyncComponent, defineComponent, h, type PropType, type VNode } from 'vue'
import { StatusChip, type StatusChipColor, type StatusChipOption, type StatusChipVariant } from '@southneuhof/loom'
import type { DisplayRendererRegistriesInput } from '@southneuhof/loom/renderers'

const chipRenderer = defineComponent({
  name: 'AppDisplayChipRenderer',
  props: {
    value: { type: null, default: undefined },
    options: { type: Object as PropType<Readonly<Record<string, StatusChipOption>>>, default: () => ({}) },
  },
  setup(props): () => VNode {
    return () => h(StatusChip, { value: props.value as string | number | boolean | null | undefined, options: props.options })
  },
})

const imageRenderer = defineAsyncComponent({
  loader: () => import('./media').then((module) => module.imageRenderer),
  suspensible: false,
}) as unknown as (typeof import('./media'))['imageRenderer']

const fileRenderer = defineAsyncComponent({
  loader: () => import('./media').then((module) => module.fileRenderer),
  suspensible: false,
}) as unknown as (typeof import('./media'))['fileRenderer']

const tagsRenderer = defineComponent({
  name: 'AppDisplayTagsRenderer',
  props: {
    value: { type: null, default: undefined },
    color: { type: String as PropType<StatusChipColor | null>, default: 'neutral' },
    variant: { type: String as PropType<StatusChipVariant>, default: 'tonal' },
  },
  setup(props) {
    return () => {
      if (!Array.isArray(props.value) || props.value.length === 0) return h('span', '-')
      return h(
        'div',
        { class: 'flex flex-wrap gap-1' },
        props.value.map((item, index) => h(StatusChip, { key: index, color: props.color, variant: props.variant, label: String(item) }))
      )
    }
  },
})

declare module '@southneuhof/loom/renderers' {
  interface DisplayRendererComponents {
    chip: typeof chipRenderer
    tags: typeof tagsRenderer
    image: typeof imageRenderer
    file: typeof fileRenderer
  }
}

export const appDisplayRenderers = {
  chip: chipRenderer,
  tags: tagsRenderer,
  image: imageRenderer,
  file: fileRenderer,
} satisfies DisplayRendererRegistriesInput
