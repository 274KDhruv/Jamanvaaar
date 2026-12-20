import assert from 'node:assert/strict'
import test from 'node:test'
import { createSmtpTransport } from './email.js'

const smtp = {
  host: 'smtp.hostinger.com',
  port: 465,
  secure: true,
  user: 'info@jamanvaaar.com',
  pass: 'test-password'
}

test('resolves IPv4 for every connection and retains the hostname for TLS', async () => {
  const resolvedAddresses = ['203.0.113.10', '203.0.113.11']
  const lookups = []
  const transportOptions = []
  let resolutionIndex = 0
  const transport = createSmtpTransport(smtp, {
    lookupHost: async (hostname, options) => {
      lookups.push({ hostname, options })
      return { address: resolvedAddresses[resolutionIndex++], family: 4 }
    },
    createTransport: (options) => {
      transportOptions.push(options)
      return {
        sendMail: async (message) => ({ accepted: [message.to] }),
        verify: async () => true
      }
    }
  })

  assert.equal(await transport.verify(), true)
  const message = { to: 'info@jamanvaaar.com' }
  assert.deepEqual(await transport.sendMail(message), { accepted: [message.to] })
  assert.deepEqual(lookups, [
    { hostname: smtp.host, options: { family: 4 } },
    { hostname: smtp.host, options: { family: 4 } }
  ])
  assert.deepEqual(transportOptions.map(({ host }) => host), resolvedAddresses)

  for (const options of transportOptions) {
    assert.equal(options.port, 465)
    assert.equal(options.secure, true)
    assert.deepEqual(options.auth, { user: smtp.user, pass: smtp.pass })
    assert.deepEqual(options.tls, {
      servername: smtp.host,
      rejectUnauthorized: true
    })
    assert.equal(options.connectionTimeout, 10_000)
    assert.equal(options.greetingTimeout, 10_000)
    assert.equal(options.socketTimeout, 20_000)
  }
})

test('rejects DNS failures and non-IPv4 lookup results without creating a transport', async () => {
  let transportCreations = 0
  const createTransport = () => {
    transportCreations += 1
    return { verify: async () => true }
  }
  const dnsFailure = createSmtpTransport(smtp, {
    lookupHost: async () => {
      throw new Error('private resolver detail')
    },
    createTransport
  })
  await assert.rejects(dnsFailure.verify(), /private resolver detail/)

  const invalidFamily = createSmtpTransport(smtp, {
    lookupHost: async () => ({ address: '2001:db8::1', family: 6 }),
    createTransport
  })
  await assert.rejects(invalidFamily.verify(), /IPv4 address/)
  assert.equal(transportCreations, 0)
})
