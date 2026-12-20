import child_process from 'node:child_process'
import packageJson from './package.json' with { type: 'json' }

import type { Plugin } from 'vite'

const getGitHash = (): string => {
  try {
    return child_process
      .execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
  } catch {
    return 'unknown'
  }
}

// Moonraker's update manager trusts release_info.json over moonraker.conf for the repo to
// update from, and compares its version with the release tag. So a CI build names the repo
// owner it is built in, and a build of a release tag takes the tag as its version: a fork's
// releases then update from the fork. Local builds keep fluidd-core and package.json.
const releaseOwner = (): string => process.env.GITHUB_REPOSITORY_OWNER || 'fluidd-core'

const releaseVersion = (): string => {
  const tag = process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : undefined

  return tag && /^v\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(tag) ? tag : `v${packageJson.version}`
}

const vitePluginInjectVersion = (): Plugin => {
  const version = releaseVersion()

  return {
    name: 'version',
    config: () => {
      return {
        define: {
          'import.meta.env.VERSION': JSON.stringify(packageJson.version),
          'import.meta.env.HASH': JSON.stringify(getGitHash())
        }
      }
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: '.version',
        source: version
      })

      this.emitFile({
        type: 'asset',
        fileName: 'release_info.json',
        source: JSON.stringify({
          project_name: 'fluidd',
          project_owner: releaseOwner(),
          version
        })
      })
    }
  }
}

export default vitePluginInjectVersion
