import { localContractPath, syncApiContract } from './sync-api-contract.mjs'

export function viteApiSync() {
  let pending
  function start() {
    return (pending ??= syncApiContract())
  }

  return {
    name: 'carta:api-sync',
    start,
    buildStart: start,
    async configureServer(server) {
      await start()
      if (!localContractPath) return

      const update = (path) => {
        if (path !== localContractPath) return
        pending = pending.catch(() => {}).then(syncApiContract)
        void pending.catch((error) => server.config.logger.error(error.message))
      }
      server.watcher.add(localContractPath)
      server.watcher.on('add', update)
      server.watcher.on('change', update)
    },
  }
}
