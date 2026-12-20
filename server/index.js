import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { readServerConfig } from './config.js'
import { createSmtpTransport } from './email.js'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(projectRoot, 'dist')

try {
  const config = readServerConfig()
  const transporter = createSmtpTransport(config.smtp)
  const app = createApp({
    transporter,
    contactFrom: config.contactFrom,
    contactTo: config.contactTo,
    distDir,
    trustProxyHops: config.trustProxyHops
  })

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`Jamanvaaar server listening on port ${config.port}.`)
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Server configuration is invalid.')
  process.exitCode = 1
}
