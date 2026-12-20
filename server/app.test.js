import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from './app.js'
import { createSmtpTransport } from './email.js'

const contactAddress = 'info@jamanvaaar.com'
const validBooking = {
  name: 'Asha Patel',
  email: 'asha@example.com',
  phone: '+91 98333 03708',
  date: '2099-12-26',
  guests: '2',
  message: 'A table near the window.',
  consent: true,
  website: ''
}

const frontendPayload = {
  name: 'Asha Patel',
  email: 'asha@example.com',
  phone: '9833303708',
  date: '2026-12-31',
  guests: '4',
  message: 'TEST ENQUIRY - Website email integration testing. Please ignore.',
  consent: true,
  website: ''
}

async function startTestServer(options = {}) {
  const app = createApp({
    transporter: { sendMail: async () => ({ accepted: [contactAddress] }) },
    contactFrom: contactAddress,
    contactTo: contactAddress,
    ...options
  })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
  }
}

async function postBooking(baseUrl, booking = validBooking) {
  return fetch(`${baseUrl}/api/booking`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(booking)
  })
}

test('health endpoint returns only a generic status', async () => {
  const server = await startTestServer()
  try {
    const response = await fetch(`${server.baseUrl}/api/health`)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { status: 'ok' })
  } finally {
    await server.close()
  }
})

test('valid booking is sent to the configured mailbox and gets SMTP acceptance response', async () => {
  let message
  const server = await startTestServer({
    transporter: {
      sendMail: async (value) => {
        message = value
        return { accepted: [contactAddress] }
      }
    }
  })

  try {
    const response = await postBooking(server.baseUrl)
    const result = await response.json()

    assert.equal(response.status, 202)
    assert.equal(result.success, true)
    assert.equal(message.to, contactAddress)
    assert.equal(message.from, contactAddress)
    assert.deepEqual(message.replyTo, { name: validBooking.name, address: validBooking.email })
    assert.match(message.subject, /New Booking Enquiry/)
    assert.match(message.text, /Customer email: asha@example.com/)
    assert.match(message.html, /Preferred booking date/)
  } finally {
    await server.close()
  }
})

test('accepts the frontend payload shape with valid booking values and mocked SMTP', async () => {
  let sentMessage
  const fixedNow = new Date('2026-12-20T15:26:59.214Z')
  const server = await startTestServer({
    now: () => fixedNow,
    transporter: {
      sendMail: async (message) => {
        sentMessage = message
        return { accepted: [contactAddress] }
      }
    }
  })

  try {
    const response = await postBooking(server.baseUrl, frontendPayload)
    const body = await response.json()

    assert.equal(response.status, 202)
    assert.equal(body.success, true)
    assert.equal(sentMessage.replyTo.address, frontendPayload.email)
    assert.match(sentMessage.subject, /2026-12-31/)
    assert.match(sentMessage.text, /Guest count: 4/)
    assert.match(sentMessage.text, /Customer phone: 9833303708/)
  } finally {
    await server.close()
  }
})

test('invalid booking and honeypot submissions are rejected without sending email', async () => {
  let sends = 0
  const server = await startTestServer({
    transporter: {
      sendMail: async () => {
        sends += 1
        return { accepted: [contactAddress] }
      }
    }
  })

  try {
    const invalid = await postBooking(server.baseUrl, { ...validBooking, guests: '9' })
    const trapped = await postBooking(server.baseUrl, { ...validBooking, website: 'bot-filled' })
    assert.equal(invalid.status, 400)
    assert.equal(trapped.status, 400)
    assert.equal(sends, 0)
  } finally {
    await server.close()
  }
})

test('a populated honeypot reproduces the generic validation rejection', async () => {
  let sends = 0
  const fixedNow = new Date('2026-12-20T15:26:59.214Z')
  const server = await startTestServer({
    now: () => fixedNow,
    transporter: {
      sendMail: async () => {
        sends += 1
        return { accepted: [contactAddress] }
      }
    }
  })

  try {
    const response = await postBooking(server.baseUrl, {
      ...frontendPayload,
      website: 'https://autofill.example'
    })
    const body = await response.json()
    assert.equal(response.status, 400)
    assert.deepEqual(body, {
      success: false,
      message: 'Please check the booking details and try again.'
    })
    assert.equal(sends, 0)
  } finally {
    await server.close()
  }
})

test('SMTP rejection without an accepted recipient cannot produce success', async () => {
  const server = await startTestServer({
    transporter: { sendMail: async () => ({ accepted: [], rejected: [contactAddress] }) }
  })

  try {
    const response = await postBooking(server.baseUrl)
    assert.equal(response.status, 503)
    assert.equal((await response.json()).success, false)
  } finally {
    await server.close()
  }
})

test('oversized JSON bodies are rejected with a safe JSON response', async () => {
  const server = await startTestServer()
  try {
    const response = await postBooking(server.baseUrl, {
      ...validBooking,
      message: 'x'.repeat(20_000)
    })
    assert.equal(response.status, 413)
    assert.deepEqual(await response.json(), {
      success: false,
      message: 'Request body is too large.'
    })
  } finally {
    await server.close()
  }
})

test('SMTP failure does not return a success response or leak the provider error', async () => {
  const server = await startTestServer({
    transporter: {
      sendMail: async () => {
        throw new Error('smtp-password-and-server-details')
      }
    }
  })

  try {
    const response = await postBooking(server.baseUrl)
    const body = await response.text()
    assert.equal(response.status, 503)
    assert.doesNotMatch(body, /smtp-password-and-server-details/)
    assert.match(body, /could not send your enquiry/i)
  } finally {
    await server.close()
  }
})

test('DNS failure cannot produce a successful booking response or expose resolver details', async () => {
  const transporter = createSmtpTransport({
    host: 'smtp.hostinger.com',
    port: 465,
    secure: true,
    user: contactAddress,
    pass: 'test-password'
  }, {
    lookupHost: async () => {
      throw new Error('private resolver detail')
    },
    createTransport: () => {
      throw new Error('Transport must not be created when DNS fails.')
    }
  })
  const server = await startTestServer({ transporter })

  try {
    const response = await postBooking(server.baseUrl)
    const body = await response.text()
    assert.equal(response.status, 503)
    assert.match(body, /could not send your enquiry/i)
    assert.doesNotMatch(body, /private resolver detail/)
  } finally {
    await server.close()
  }
})

test('unknown API routes return JSON rather than the SPA document', async () => {
  const server = await startTestServer()
  try {
    const response = await fetch(`${server.baseUrl}/api/not-a-route`)
    assert.equal(response.status, 404)
    assert.match(response.headers.get('content-type'), /application\/json/)
    assert.deepEqual(await response.json(), {
      success: false,
      message: 'API route not found.'
    })
  } finally {
    await server.close()
  }
})

test('rate limiter rejects requests beyond its configured limit', async () => {
  const server = await startTestServer({ rateLimitMax: 1 })
  try {
    assert.equal((await postBooking(server.baseUrl)).status, 202)
    const limited = await postBooking(server.baseUrl)
    assert.equal(limited.status, 429)
  } finally {
    await server.close()
  }
})

test('all frontend routes and direct refreshes receive the Vite SPA document', async () => {
  const server = await startTestServer()
  try {
    for (const route of ['/', '/about-us', '/media', '/contact', '/terms', '/privacy']) {
      const response = await fetch(`${server.baseUrl}${route}`)
      assert.equal(response.status, 200, route)
      assert.match(await response.text(), /<div id="root"><\/div>/, route)
    }
  } finally {
    await server.close()
  }
})

test('security headers are enabled without exposing Express identification', async () => {
  const server = await startTestServer()
  try {
    const response = await fetch(`${server.baseUrl}/api/health`)
    assert.equal(response.headers.get('x-powered-by'), null)
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    assert.ok(response.headers.get('content-security-policy'))
  } finally {
    await server.close()
  }
})
