/** Starts one app with the variables of .env, on its own port: `node start.js next`. */
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

export const APPS = {
  studio: {port: 3333, command: ['sanity', 'dev']},
  html: {port: 4310, command: ['vite', '--strictPort']},
  react: {port: 4311, command: ['vite', '--strictPort']},
  vue: {port: 4312, command: ['vite', '--strictPort']},
  next: {port: 4313, command: ['next', 'dev']},
  nuxt: {port: 4314, command: ['nuxt', 'dev']},
}

export const at = (path) => fileURLToPath(new URL(path, import.meta.url))

export function start(name, options = {}) {
  const {port, command} = APPS[name]
  const [bin, ...args] = command
  return spawn(at(`node_modules/.bin/${bin}`), [...args, '--port', String(port)], {
    cwd: at(name),
    stdio: 'inherit',
    ...options,
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const name = process.argv[2]
  if (!APPS[name]) throw new Error(`Choose one of: ${Object.keys(APPS).join(', ')}`)
  if (existsSync(at('.env'))) process.loadEnvFile(at('.env'))
  if (!process.env.SANITY_STUDIO_PROJECT_ID) throw new Error('Copy .env.example to .env and fill it in')
  start(name).on('exit', (code) => process.exit(code ?? 0))
}
