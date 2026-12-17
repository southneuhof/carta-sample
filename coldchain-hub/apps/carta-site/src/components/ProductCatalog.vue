<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

const ready = ref(false)
onMounted(() => { ready.value = true })

const products = ref([
  { sku: 'A-100', name: 'Grid notebook' },
  { sku: 'A-101', name: 'Pencil set' },
])
const role = ref('Editor')
const search = ref('')
const sku = ref('')
const name = ref('')
const editing = ref<number>()
const message = ref('')
const matching = computed(() => {
  const term = search.value.trim().toLowerCase()
  return products.value.filter(product => [product.name, product.sku].some(field => field.toLowerCase().includes(term)))
})
const duplicate = computed(() => products.value.some((product, index) =>
  index !== editing.value && product.sku.toLowerCase() === sku.value.trim().toLowerCase()
))

function edit(index?: number) {
  editing.value = index
  const product = index === undefined ? undefined : products.value[index]
  sku.value = product?.sku ?? ''
  name.value = product?.name ?? ''
  message.value = ''
}

function save() {
  if (role.value !== 'Editor' || duplicate.value || !sku.value.trim() || !name.value.trim()) return
  const product = { sku: sku.value.trim(), name: name.value.trim() }
  products.value[editing.value ?? products.value.length] = product
  edit()
  search.value = ''
  message.value = `Saved ${product.name}.`
}
</script>

<template>
  <section class="catalog" :inert="!ready" aria-label="Product catalog example" data-pagefind-ignore>
    <header>
      <strong>Products</strong>
      <label>View as
        <select v-model="role" @change="edit()">
          <option>Editor</option>
          <option>Viewer</option>
        </select>
      </label>
    </header>
    <input v-model="search" type="search" aria-label="Search products" placeholder="Search by name or SKU" />
    <ul>
      <li v-for="product in matching" :key="product.sku">
        <span>{{ product.name }} <small>{{ product.sku }}</small></span>
        <button v-if="role === 'Editor'" :aria-label="`Edit ${product.name}`" @click="edit(products.indexOf(product))">Edit</button>
      </li>
      <li v-if="!matching.length">No products match your search.</li>
    </ul>
    <form v-if="role === 'Editor'" @submit.prevent="save">
      <label>Name<input v-model="name" required @input="message = ''" /></label>
      <label>SKU<input v-model="sku" required :aria-invalid="duplicate" aria-describedby="sku-error" @input="message = ''" /></label>
      <div>
        <button type="submit" :disabled="duplicate || !name.trim() || !sku.trim()">{{ editing === undefined ? 'Add product' : 'Save' }}</button>
        <button v-if="editing !== undefined" type="button" @click="edit()">Cancel</button>
      </div>
      <p id="sku-error" role="alert">{{ duplicate ? 'This SKU is already in use.' : '' }}</p>
    </form>
    <p role="status">{{ role === 'Viewer' ? 'You have read-only access.' : message }}</p>
  </section>
</template>

<style scoped>
.catalog { margin-block: 1.25rem; padding: 1.25rem; background: var(--md-sys-color-surface-container-low); border-radius: 1.25rem; }
header, li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .5rem; }
header { margin-bottom: 1rem; }
strong { font-size: 1.25rem; }
input, select { background: var(--md-sys-color-surface-container-lowest); border: 1px solid var(--md-sys-color-outline); border-radius: .5rem; padding: .45rem .6rem; }
input { display: block; width: 100%; min-width: 0; }
select { margin-left: .25rem; }
li { border-bottom: 1px solid var(--md-sys-color-outline-variant); padding: .5rem 0; overflow-wrap: anywhere; }
small { display: block; color: var(--md-sys-color-on-surface-variant); }
button { padding: .5rem .9rem; border-radius: 2rem; color: var(--md-sys-color-primary); cursor: pointer; }
button:hover { background: var(--md-sys-color-surface-container-high); }
button[type="submit"] { color: var(--md-sys-color-on-primary); background: var(--md-sys-color-primary); }
button:disabled { opacity: .5; cursor: default; }
form { display: grid; gap: .75rem; align-items: end; margin-top: 1rem; }
p:empty { display: none; }
p[role="alert"] { color: var(--md-sys-color-error); grid-column: 1 / -1; }
p[role="status"] { margin-top: .75rem; }
@media (min-width: 48rem) {
  form { grid-template-columns: minmax(0, 1fr) minmax(0, .65fr) auto; }
}
</style>
