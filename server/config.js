import { isValidEmailAddress } from './booking.js'

function requiredValue(env, name) {
  const value = env[name]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value.trim()
}

function parseInteger(value, name, { min, max }) {
  if (!/^\d+$/.test(value)) {
    throw new Error(`${name} must be a whole number.`)
  }
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be between ${min} and ${max}.`)
  }
  return parsed
}

export function readServerConfig(env = process.env) {
  const smtpHost = requiredValue(env, 'SMTP_HOST')
  if (/[\s\r\n]/.test(smtpHost)) {
    throw new Error('SMTP_HOST must be a valid hostname.')
  }

  const smtpPort = parseInteger(requiredValue(env, 'SMTP_PORT'), 'SMTP_PORT', {
    min: 1,
    max: 65535
  })
  const secureValue = requiredValue(env, 'SMTP_SECURE').toLowerCase()
  if (secureValue !== 'true' && secureValue !== 'false') {
    throw new Error('SMTP_SECURE must be true or false.')
  }

  const smtpUser = requiredValue(env, 'SMTP_USER')
  const smtpPass = env.SMTP_PASS
  if (typeof smtpPass !== 'string' || smtpPass.trim() === '') {
    throw new Error('Missing required environment variable: SMTP_PASS')
  }
  const contactFrom = requiredValue(env, 'CONTACT_FROM')
  const contactTo = requiredValue(env, 'CONTACT_TO')

  if (!isValidEmailAddress(smtpUser)) {
    throw new Error('SMTP_USER must be a valid email address.')
  }
  if (!isValidEmailAddress(contactFrom) || contactFrom.toLowerCase() !== smtpUser.toLowerCase()) {
    throw new Error('CONTACT_FROM must match the authenticated SMTP_USER address.')
  }
  if (!isValidEmailAddress(contactTo)) {
    throw new Error('CONTACT_TO must be a valid email address.')
  }

  const port = env.PORT
    ? parseInteger(env.PORT, 'PORT', { min: 1, max: 65535 })
    : 3000
  const trustProxyHops = env.TRUST_PROXY_HOPS
    ? parseInteger(env.TRUST_PROXY_HOPS, 'TRUST_PROXY_HOPS', { min: 0, max: 5 })
    : 0

  return {
    port,
    trustProxyHops,
    smtp: {
      host: smtpHost,
      port: smtpPort,
      secure: secureValue === 'true',
      user: smtpUser,
      pass: smtpPass
    },
    contactFrom,
    contactTo
  }
}
