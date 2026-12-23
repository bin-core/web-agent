#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const skillRoot = path.resolve(import.meta.dirname, '..')
const source = path.join(skillRoot, 'assets', 'web-agent-plugin.umd.js')

function usage() {
  process.stdout.write(`Usage:
  node scripts/install-umd.mjs --target <project-root> [--public-dir public] [--filename web-agent-plugin.umd.js]
`)
}

function parseArgs(argv) {
  const values = {}
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]
    if (token === '--help' || token === '-h') {
      usage()
      process.exit(0)
    }
    if (!token.startsWith('--')) {
      throw new Error(`Unexpected argument: ${token}`)
    }
    const key = token.slice(2)
    const value = argv[index + 1]
    if (!value || value.startsWith('--')) {
      throw new Error(`Missing value for --${key}`)
    }
    values[key] = value
    index += 1
  }
  return values
}

try {
  const args = parseArgs(process.argv.slice(2))
  if (!args.target) {
    usage()
    throw new Error('--target is required')
  }
  if (!fs.existsSync(source)) {
    throw new Error(`Bundled UMD asset is missing: ${source}`)
  }

  const targetRoot = path.resolve(args.target)
  if (!fs.existsSync(targetRoot) || !fs.statSync(targetRoot).isDirectory()) {
    throw new Error(`Target project directory does not exist: ${targetRoot}`)
  }

  const publicDir = args['public-dir'] || 'public'
  const publicRoot = path.resolve(targetRoot, publicDir)
  if (publicRoot !== targetRoot && !publicRoot.startsWith(`${targetRoot}${path.sep}`)) {
    throw new Error('--public-dir must resolve inside the target project')
  }

  const filename = args.filename || 'web-agent-plugin.umd.js'
  if (path.basename(filename) !== filename) {
    throw new Error('--filename must be a file name without directories')
  }

  fs.mkdirSync(publicRoot, { recursive: true })
  const destination = path.join(publicRoot, filename)
  fs.copyFileSync(source, destination)

  process.stdout.write(
    `${JSON.stringify({
      source,
      target: destination,
      bytes: fs.statSync(destination).size
    })}\n`
  )
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
}
