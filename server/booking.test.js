import assert from 'node:assert/strict'
import test from 'node:test'
import { createBookingEmail, formatSubmittedAtIST, validateBooking } from './booking.js'
import { readServerConfig } from './config.js'

const validBooking = {
  name: 'Asha Patel',
  email: 'asha@example.com',
  phone: '+91 98333 03708',
  date: '2099-12-26',
  guests: '2',
  message: 'A table near the window, please.',
  consent: true
}

test('validates booking fields and normalizes guest count', () => {
  const result = validateBooking(validBooking)
  assert.equal(result.valid, true)
  assert.equal(result.booking.guests, 2)
  assert.equal(result.booking.name, 'Asha Patel')
})

test('accepts the reported booking values using the frontend field formats', () => {
  const now = new Date('2026-12-20T15:26:59.214Z')
  const result = validateBooking({
    name: 'Asha Patel',
    email: 'asha@example.com',
    phone: '9833303708',
    date: '2026-12-31',
    guests: '4',
    message: 'TEST ENQUIRY - Website email integration testing. Please ignore.',
    consent: true,
    website: ''
  }, now)

  assert.equal(result.valid, true)
  assert.equal(result.booking.phone, '9833303708')
  assert.equal(result.booking.date, '2026-12-31')
  assert.equal(result.booking.guests, 4)
})

test('rejects invalid email, phone, guest count and missing consent', () => {
  const result = validateBooking({
    ...validBooking,
    email: 'not-an-email',
    phone: 'phone',
    guests: '9',
    consent: false
  })

  assert.equal(result.valid, false)
  assert.deepEqual(Object.keys(result.errors).sort(), ['consent', 'email', 'guests', 'phone'])
})

test('rejects past dates relative to the IST calendar day', () => {
  const now = new Date('2026-05-10T18:31:00.000Z')
  const result = validateBooking({ ...validBooking, date: '2026-05-10' }, now)
  assert.equal(result.valid, false)
  assert.equal(result.errors.date, 'Choose a booking date that is today or later.')
})

test('only accepts the existing Thursday through Saturday booking days', () => {
  const result = validateBooking({ ...validBooking, date: '2099-12-28' })
  assert.equal(result.valid, false)
  assert.equal(result.errors.date, 'Reservations are available Thursday, Friday, and Saturday.')
})

test('rejects impossible dates and overlong messages', () => {
  const result = validateBooking({
    ...validBooking,
    date: '2099-02-31',
    message: 'x'.repeat(2001)
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.date)
  assert.ok(result.errors.message)
})

test('email content includes all fields and escapes HTML', () => {
  const booking = {
    ...validBooking,
    name: '<img src=x onerror=alert(1)>',
    message: '<script>alert("x")</script>'
  }
  const email = createBookingEmail(booking, new Date('2026-05-11T00:00:00.000Z'))

  assert.equal(email.subject, 'New Booking Enquiry | <img src=x onerror=alert(1)> | 2099-12-26')
  assert.match(email.text, /Customer phone: \+91 98333 03708/)
  assert.match(email.text, /Guest count: 2/)
  assert.match(email.text, /Submitted: .*IST/)
  assert.match(email.html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/)
  assert.doesNotMatch(email.html, /<script>/)
  assert.match(email.html, /not a confirmed reservation/i)
})

test('formats submission timestamps in the IST timezone', () => {
  assert.match(formatSubmittedAtIST(new Date('2026-05-11T00:00:00.000Z')), /IST$/)
})

test('requires SMTP settings and aligns sender with authenticated mailbox', () => {
  const env = {
    SMTP_HOST: 'smtp.hostinger.com',
    SMTP_PORT: '465',
    SMTP_SECURE: 'true',
    SMTP_USER: 'info@jamanvaaar.com',
    SMTP_PASS: 'not-a-real-password',
    CONTACT_FROM: 'info@jamanvaaar.com',
    CONTACT_TO: 'info@jamanvaaar.com',
    TRUST_PROXY_HOPS: '0'
  }

  assert.equal(readServerConfig(env).smtp.port, 465)
  assert.throws(
    () => readServerConfig({ ...env, CONTACT_FROM: 'other@example.com' }),
    /CONTACT_FROM must match/
  )
  assert.throws(
    () => readServerConfig({ ...env, SMTP_PASS: '' }),
    /SMTP_PASS/
  )
})
