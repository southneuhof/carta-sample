import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const defaultBranch = 'main'
const packages = [
  { dir: 'packages/spool', remote: 'https://github.com/southneuhof/spool.git', remoteName: 'pkg-spool', branch: 'carta' },
  { dir: 'packages/loom', remote: 'https://github.com/southneuhof/loom.git', remoteName: 'pkg-loom' },
  { dir: 'packages/sprindle', remote: 'https://github.com/southneuhof/sprindle.git', remoteName: 'pkg-sprindle' },
]

function runGit(args, inherit = false) {
  const output = execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'] })
  return typeof output === 'string' ? output.trim() : ''
}

function ensureClean() {
  if (runGit(['status', '--short'])) throw new Error('Working tree must be clean before syncing package branches.')
}

function ensureRemote({ remoteName, remote }) {
  if (!runGit(['remote']).split('\n').includes(remoteName)) runGit(['remote', 'add', remoteName, remote], true)
  else if (runGit(['remote', 'get-url', remoteName]) !== remote) runGit(['remote', 'set-url', remoteName, remote], true)
}

function remoteRefs(...args) {
  try { return runGit(['ls-remote', '--exit-code', ...args]) } catch (error) { if (error.status === 2) return ''; throw error }
}

function sourceBranch(pkg) {
  const preferred = pkg.branch ?? defaultBranch
  if (remoteRefs('--heads', pkg.remote, `refs/heads/${preferred}`)) return preferred
  return pkg.branch ? undefined : remoteRefs('--symref', pkg.remote, 'HEAD').match(/^ref: refs\/heads\/([^\s]+)\s+HEAD$/m)?.[1]
}

function syncSubtrees(mode) {
  ensureClean()
  for (const pkg of packages) {
    ensureRemote(pkg)
    if (mode === 'add' && existsSync(join(repoRoot, pkg.dir, 'package.json'))) { console.log(`ok ${pkg.dir} already present`); continue }
    const branch = sourceBranch(pkg)
    if (!branch) { console.log(`skip ${pkg.dir} because no source branch exists`); continue }
    console.log(`${mode} ${pkg.dir} from ${pkg.remoteName}#${branch}`)
    runGit(['subtree', mode, `--prefix=${pkg.dir}`, pkg.remoteName, branch, '--squash'], true)
  }
}

function pushPackages() {
  ensureClean()
  for (const pkg of packages) {
    ensureRemote(pkg)
    const branch = pkg.branch ?? defaultBranch
    console.log(`split ${pkg.dir}`)
    const splitSha = runGit(['subtree', 'split', `--prefix=${pkg.dir}`])
    console.log(`push ${pkg.dir} to ${pkg.remoteName}#${branch}`)
    runGit(['push', pkg.remoteName, `${splitSha}:refs/heads/${branch}`], true)
  }
}

const actions = {
  bootstrap: () => syncSubtrees('add'),
  pull: () => syncSubtrees('pull'),
  push: pushPackages,
  status() {
    for (const pkg of packages) {
      const changed = runGit(['--no-optional-locks', 'status', '--short', '--', pkg.dir]).split('\n').filter(Boolean).length
      const last = runGit(['log', '-1', '--format=%h %s', '--', pkg.dir]) || 'untracked in history'
      console.log(`${pkg.dir} | branch=${sourceBranch(pkg) ?? 'missing'} | changes=${changed} | last=${last}`)
    }
  },
  'push-all'() {
    pushPackages()
    const branch = runGit(['branch', '--show-current'])
    if (!branch) throw new Error('Cannot push the mirror repo from a detached HEAD.')
    console.log(`push repo branch ${branch}`)
    runGit(['push', 'origin', branch], true)
  },
}

const command = process.argv[2]
if (!command || !actions[command]) throw new Error(`Usage: node scripts/package-repos.mjs <${Object.keys(actions).join('|')}>`)
actions[command]()
