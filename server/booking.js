const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function containsControlCharacters(value) {
  return [...value].some((character) => {
    const code = character.charCodeAt(0)
    return code < 32 || code === 127
  })
}

export function isValidEmailAddress(value) {
  return typeof value === 'string' &&
    value.length <= 254 &&
    !containsControlCharacters(value) &&
    EMAIL_PATTERN.test(value)
}

function getISTDate(now) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

export function validateBooking(input, now = new Date()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: { form: 'Invalid booking details.' } }
  }

  const errors = {}
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim() : ''
  const phone = typeof input.phone === 'string' ? input.phone.trim() : ''
  const date = typeof input.date === 'string' ? input.date : ''
  const guests = typeof input.guests === 'string' || Number.isInteger(input.guests)
    ? String(input.guests)
    : ''
  const message = input.message === undefined || input.message === null
    ? ''
    : typeof input.message === 'string'
      ? input.message.trim()
      : null

  if (!name || name.length > 100 || containsControlCharacters(name)) {
    errors.name = 'Enter a name of up to 100 characters.'
  }

  if (!isValidEmailAddress(email)) {
    errors.email = 'Enter a valid email address.'
  }

  const phoneDigits = phone.replace(/\D/g, '')
  if (
    phone.length > 30 ||
    !/^\+?[0-9\s().-]+$/.test(phone) ||
    phoneDigits.length < 7 ||
    phoneDigits.length > 15
  ) {
    errors.phone = 'Enter a valid phone number.'
  }

  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const parsedDate = dateParts
    ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3])))
    : null
  const validCalendarDate = dateParts &&
    Number(dateParts[1]) >= 1000 &&
    parsedDate.toISOString().slice(0, 10) === date

  if (!validCalendarDate) {
    errors.date = 'Enter a valid booking date.'
  } else if (date < getISTDate(now)) {
    errors.date = 'Choose a booking date that is today or later.'
  } else if (![4, 5, 6].includes(parsedDate.getUTCDay())) {
    errors.date = 'Reservations are available Thursday, Friday, and Saturday.'
  }

  if (!/^[1-8]$/.test(guests)) {
    errors.guests = 'Choose between 1 and 8 guests.'
  }

  if (message === null || message.length > 2000) {
    errors.message = 'The additional message must be 2,000 characters or fewer.'
  }

  if (input.consent !== true) {
    errors.consent = 'Consent is required to send this enquiry.'
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors }
  }

  return {
    valid: true,
    booking: { name, email, phone, date, guests: Number(guests), message }
  }
}

export function formatSubmittedAtIST(date = new Date()) {
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'long'
  }).format(date)
  return `${formatted} IST`
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function createBookingEmail(booking, submittedAt = new Date()) {
  const safeName = escapeHtml(booking.name)
  const safeEmail = escapeHtml(booking.email)
  const safePhone = escapeHtml(booking.phone)
  const safeDate = escapeHtml(booking.date)
  const safeGuests = escapeHtml(booking.guests)
  const safeMessage = escapeHtml(booking.message || 'None provided')
  const submittedAtIST = formatSubmittedAtIST(submittedAt)
  const subject = `New Booking Enquiry | ${booking.name} | ${booking.date}`
  const text = [
    'New booking enquiry (not a confirmed reservation)',
    '',
    `Customer name: ${booking.name}`,
    `Customer email: ${booking.email}`,
    `Customer phone: ${booking.phone}`,
    `Preferred booking date: ${booking.date}`,
    `Guest count: ${booking.guests}`,
    `Additional message: ${booking.message || 'None provided'}`,
    `Submitted: ${submittedAtIST}`,
    '',
    'This enquiry is not a confirmed reservation.'
  ].join('\n')
  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8f4eb;font-family:Arial,sans-serif;color:#30251f">
    <main style="max-width:640px;margin:0 auto;padding:28px;background:#fff;border:1px solid #eadfce;border-radius:12px">
      <h1 style="margin:0 0 8px;color:#8b1d22;font-size:22px">New Booking Enquiry</h1>
      <p style="margin:0 0 24px;color:#655b52">This is an enquiry, not a confirmed reservation.</p>
      <table style="width:100%;border-collapse:collapse">
        <tbody>
          <tr><th align="left" style="padding:10px;border-bottom:1px solid #eee">Customer name</th><td style="padding:10px;border-bottom:1px solid #eee">${safeName}</td></tr>
          <tr><th align="left" style="padding:10px;border-bottom:1px solid #eee">Customer email</th><td style="padding:10px;border-bottom:1px solid #eee">${safeEmail}</td></tr>
          <tr><th align="left" style="padding:10px;border-bottom:1px solid #eee">Customer phone</th><td style="padding:10px;border-bottom:1px solid #eee">${safePhone}</td></tr>
          <tr><th align="left" style="padding:10px;border-bottom:1px solid #eee">Preferred booking date</th><td style="padding:10px;border-bottom:1px solid #eee">${safeDate}</td></tr>
          <tr><th align="left" style="padding:10px;border-bottom:1px solid #eee">Guest count</th><td style="padding:10px;border-bottom:1px solid #eee">${safeGuests}</td></tr>
          <tr><th align="left" style="padding:10px;border-bottom:1px solid #eee">Additional message</th><td style="padding:10px;border-bottom:1px solid #eee;white-space:pre-wrap">${safeMessage}</td></tr>
          <tr><th align="left" style="padding:10px">Submitted (IST)</th><td style="padding:10px">${escapeHtml(submittedAtIST)}</td></tr>
        </tbody>
      </table>
    </main>
  </body>
</html>`

  return { subject, text, html }
}
