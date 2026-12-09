import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

// Consumer apps run Tailwind v4, which does not scan node_modules. Classes used only by this
// module (such as `dark:text-gray-100`) are never generated there, so dark mode fell back to
// the light colour. Text colours must use Nuxt UI's semantic utilities (text-highlighted,
// text-toned, text-muted, ...), which Nuxt UI's own theme always generates.
const runtimeDir = join(__dirname, '../../src/runtime')

const vueFiles = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  if (statSync(path).isDirectory()) return vueFiles(path)
  return path.endsWith('.vue') ? [path] : []
})

describe('runtime text colours', () => {
  it('do not depend on dark:text-gray-* variants the consumer app never generates', () => {
    const offenders = vueFiles(runtimeDir)
      .flatMap(file => (readFileSync(file, 'utf8').match(/dark:text-gray-\d{3}/g) || [])
        .map(cls => `${file.replace(runtimeDir, '')}: ${cls}`))
    expect(offenders).toEqual([])
  })
})
