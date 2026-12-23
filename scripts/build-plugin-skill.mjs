import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { spawnSync } from 'node:child_process'

const root = path.resolve(import.meta.dirname, '..')
const pluginPackage = JSON.parse(
  fs.readFileSync(path.join(root, 'packages/plugin/package.json'), 'utf8')
)
const source = path.join(root, 'packages/plugin/dist/web-agent-plugin.umd.js')
const docSkillRoot = path.join(root, 'skills/web-agent-doc')
const artifacts = path.join(root, 'artifacts')
const environment = process.argv[2]?.trim() || null
const environments = new Set(['development', 'test', 'production'])

if (environment && !environments.has(environment)) {
  throw new Error(`Unsupported environment: ${environment}`)
}

if (!fs.existsSync(source)) {
  throw new Error(`UMD build output is missing: ${source}`)
}

for (const file of [
  'third-party-integration.md',
  'integration-frameworks.md',
  'security.md',
  'real-api-setup.md',
  'web-agent-api-compatibility.md'
]) {
  fs.copyFileSync(
    path.join(root, 'docs', file),
    path.join(docSkillRoot, 'references', file)
  )
}

fs.mkdirSync(artifacts, { recursive: true })
const packageRoot = environment
  ? path.join(artifacts, environment, 'package')
  : path.join(root, 'skills')
if (environment) {
  fs.rmSync(packageRoot, { recursive: true, force: true })
  fs.mkdirSync(path.dirname(packageRoot), { recursive: true })
  fs.cpSync(path.join(root, 'skills'), packageRoot, { recursive: true })
}

const assetRoot = path.join(packageRoot, 'web-agent-install', 'assets')
const asset = path.join(assetRoot, 'web-agent-plugin.umd.js')
const manifest = path.join(assetRoot, 'manifest.json')
fs.mkdirSync(assetRoot, { recursive: true })
fs.copyFileSync(source, asset)

const bytes = fs.statSync(asset).size
const sha256 = crypto.createHash('sha256').update(fs.readFileSync(asset)).digest('hex')
fs.writeFileSync(
  manifest,
  `${JSON.stringify(
    {
      name: pluginPackage.name,
      version: pluginPackage.version,
      ...(environment ? { environment } : {}),
      global: 'WebAgentPlugin',
      file: 'web-agent-plugin.umd.js',
      bytes,
      sha256
    },
    null,
    2
  )}\n`
)

const archive = environment
  ? path.join(artifacts, environment, 'web-agent-skills.zip')
  : path.join(artifacts, 'web-agent-skills.zip')
fs.rmSync(archive, { force: true })
const zipped = spawnSync(
  'zip',
  ['-qr', archive, 'README.md', 'web-agent-install', 'web-agent-doc'],
  {
    cwd: packageRoot,
    stdio: 'inherit'
  }
)
if (zipped.error) throw zipped.error
if (zipped.status !== 0) {
  throw new Error(`zip exited with status ${zipped.status ?? 'unknown'}`)
}

process.stdout.write(
  `${JSON.stringify({
    asset,
    manifest,
    archive,
    environment,
    bytes,
    sha256
  })}\n`
)
