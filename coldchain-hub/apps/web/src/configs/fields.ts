import type { LabelDictionary } from '@southneuhof/loom'

export const statusCatalog = {
  active: { color: 'success', label: 'Active' },
  non_active: { color: 'neutral', label: 'Inactive' },
  expired: { color: 'error', label: 'Expired' },
  expiring_soon: { color: 'warning', label: 'Expiring soon' },
} as const

export const editableStatusCodes = ['active', 'non_active'] as const

export const activeCatalog = {
  true: { color: 'success', label: 'Active' },
  false: { color: 'error', label: 'Inactive' },
} as const

const statusCodeChoices = editableStatusCodes.map((id) => ({ id, name: statusCatalog[id].label }))

export const appLabels = {
  name: 'Name',
  code: 'Code',
  email: 'Email',
  description: 'Description',
  active: 'Status',
  statusCode: 'Status',
  createdAt: 'Created At',
  updatedAt: 'Updated At',
} as const satisfies LabelDictionary

export const appDisplayPresets = {
  active: { renderer: 'chip', props: { options: activeCatalog } },
  statusCode: { renderer: 'chip', props: { options: statusCatalog } },
  createdAt: { format: 'datetime' },
  updatedAt: { format: 'datetime' },
} as const

export const appInputPresets = {
  name: { renderer: 'text' },
  code: { renderer: 'text' },
  email: { renderer: 'text', props: { type: 'email' } },
  description: { renderer: 'textarea' },
  active: { renderer: 'switch', initialValue: () => true },
  statusCode: { renderer: 'radio', props: { data: statusCodeChoices } },
} as const
