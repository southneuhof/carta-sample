import { configDefaults, defineWorkspace } from 'vitest/config'

const mockedSpecs = ['src/__tests__/files.spec.ts']

export default defineWorkspace([
  {
    test: {
      name: 'shared',
      testTimeout: 15000,
      pool: 'threads',
      poolOptions: { threads: { singleThread: true, isolate: false } },
      exclude: [...configDefaults.exclude, ...mockedSpecs],
    },
  },
  {
    test: {
      name: 'isolated',
      testTimeout: 15000,
      pool: 'threads',
      isolate: true,
      include: mockedSpecs,
    },
  },
])
