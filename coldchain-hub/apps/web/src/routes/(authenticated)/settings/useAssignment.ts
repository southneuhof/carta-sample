import { reactive, type ComputedRef } from 'vue'
import { toast } from 'vue-sonner'
import type { ResourceCustomHandle } from '@southneuhof/loom'
import { errorMessage } from '@/utils/error-message'

type SetAssignment = (owner: string, id: string, assigned: boolean) => unknown

export function useAssignment<Row extends { id: string; assigned: boolean }>(
  owner: ComputedRef<string>,
  command: ResourceCustomHandle<SetAssignment, string, Row>,
  key: (row: Row) => string,
  failure: string
) {
  const pending = reactive(new Map<string, boolean>())

  function disabled(record: Row) {
    return pending.has(key(record)) || !command.withContext({ record }).can(owner.value, record.id, !record.assigned)
  }

  async function toggle(record: Row) {
    if (disabled(record)) return
    const id = key(record)
    const next = !record.assigned
    pending.set(id, next)
    try {
      await command.withContext({ record }).run(owner.value, record.id, next)
    } catch (error) {
      toast.error(errorMessage(error, failure))
    } finally {
      pending.delete(id)
    }
  }

  return { disabled, toggle, assigned: (row: Row) => pending.get(key(row)) ?? row.assigned }
}
