import { defineComponent, h } from 'vue'
import { FileComponent, ImagePreviewMulti, type AssetValue } from '@southneuhof/loom'

export const imageRenderer = defineComponent({
  name: 'AppDisplayImageRenderer',
  props: { value: { type: null, default: undefined } },
  setup(props) {
    return () => {
      if (props.value == null || (Array.isArray(props.value) && props.value.length === 0)) return h('span', '-')
      const values = Array.isArray(props.value) ? props.value : [props.value]
      return h(ImagePreviewMulti, { assets: values as AssetValue[], disableControls: true })
    }
  },
})

export const fileRenderer = defineComponent({
  name: 'AppDisplayFileRenderer',
  props: { value: { type: null, default: undefined } },
  setup(props) {
    return () => {
      if (props.value == null || (Array.isArray(props.value) && props.value.length === 0)) return h('span', '-')
      const files = Array.isArray(props.value) ? props.value : [props.value]
      return h(
        'div',
        { class: 'flex flex-col gap-1' },
        files.map((file, index) => h(FileComponent, { key: index, asset: file as AssetValue, style: 'link' }))
      )
    }
  },
})
