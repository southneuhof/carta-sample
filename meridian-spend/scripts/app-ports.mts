export function appPort(value: string | undefined) {
  const port = Number(value)
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : undefined
}

export function requiredPort(value: string, name: string, owner: string) {
  const port = appPort(value)
  if (port === undefined) throw new Error(`${name} is invalid in ${owner}. Set ${name} to a port 1-65535.`)
  return String(port)
}

interface AppUrls {
  apiPort: string
  webPort: string
  betterAuthUrl: string
  appOrigin: string
  viteApiUrl: string
}

export function checkAppUrls(urls: AppUrls, apiEnv: string, webEnv: string) {
  for (const [name, url, owner, portName, expected, portOwner] of [
    ['BETTER_AUTH_URL', urls.betterAuthUrl, apiEnv, 'API_PORT', urls.apiPort, apiEnv],
    ['VITE_API_URL', urls.viteApiUrl, webEnv, 'API_PORT', urls.apiPort, apiEnv],
    ['APP_ORIGIN', urls.appOrigin, apiEnv, 'WEB_PORT', urls.webPort, webEnv],
  ] as const) {
    const port = URL.parse(url)?.port
    if (!port) throw new Error(`${name} is invalid in ${owner}. Set ${name} to a URL with an explicit port.`)
    if (port !== expected) throw new Error(`${name} port must equal ${portName} in ${portOwner}.`)
  }
  return urls
}
