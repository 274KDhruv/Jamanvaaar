import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import path from 'node:path'
import { createBookingEmail, validateBooking } from './booking.js'

const genericSendFailure = 'We could not send your enquiry right now. Please try again later.'

export function createApp({
  transporter,
  contactFrom,
  contactTo,
  distDir = path.resolve('dist'),
  trustProxyHops = 0,
  rateLimitWindowMs = 15 * 60 * 1000,
  rateLimitMax = 5,
  now = () => new Date()
}) {
  if (!transporter || typeof transporter.sendMail !== 'function') {
    throw new TypeError('An email transporter is required.')
  }
  if (!contactFrom || !contactTo) {
    throw new TypeError('Booking email addresses are required.')
  }

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', trustProxyHops)
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https://upload.wikimedia.org'],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        upgradeInsecureRequests: []
      }
    }
  }))
  app.use(express.json({ limit: '16kb', strict: true }))

  app.get('/api/health', (req, res) => {
    res.set('Cache-Control', 'no-store')
    res.json({ status: 'ok' })
  })

  const bookingLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    limit: rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        message: 'Too many booking enquiries. Please wait before trying again.'
      })
    }
  })

  app.post('/api/booking', bookingLimiter, async (req, res) => {
    if (
      req.body?.website !== undefined &&
      (typeof req.body.website !== 'string' || req.body.website.trim() !== '')
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please check the booking details and try again.'
      })
    }

    const result = validateBooking(req.body, now())
    if (!result.valid) {
      return res.status(400).json({
        success: false,
        message: 'Please check the booking details and try again.',
        errors: result.errors
      })
    }

    const booking = result.booking
    const email = createBookingEmail(booking)

    try {
      const delivery = await transporter.sendMail({
        from: contactFrom,
        to: contactTo,
        replyTo: { name: booking.name, address: booking.email },
        ...email
      })
      const acceptedRecipients = Array.isArray(delivery?.accepted)
        ? delivery.accepted.map((recipient) =>
          typeof recipient === 'string' ? recipient : recipient?.address
        )
        : []

      if (!acceptedRecipients.some((recipient) =>
        typeof recipient === 'string' && recipient.toLowerCase() === contactTo.toLowerCase()
      )) {
        console.error('Booking enquiry was not accepted by the SMTP server.')
        return res.status(503).json({ success: false, message: genericSendFailure })
      }

      return res.status(202).json({
        success: true,
        message: 'Your booking enquiry was sent. This is not a confirmed reservation.'
      })
    } catch {
      console.error('Booking enquiry email delivery failed.')
      return res.status(503).json({ success: false, message: genericSendFailure })
    }
  })

  app.use('/api', (req, res) => {
    res.status(404).json({ success: false, message: 'API route not found.' })
  })

  app.use(express.static(distDir, { index: false }))
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next()
    if (!req.accepts('html')) return next()
    res.sendFile(path.join(distDir, 'index.html'), (error) => {
      if (error) next(error)
    })
  })

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)

    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
      ? error.status
      : 500
    const apiRequest = req.path === '/api' || req.path.startsWith('/api/')

    if (status >= 500) {
      console.error('Request processing failed.')
    }

    const message = status === 413
      ? 'Request body is too large.'
      : status >= 500
        ? 'The request could not be completed.'
        : 'Invalid request.'

    if (apiRequest) {
      return res.status(status).json({ success: false, message })
    }
    return res.status(status).type('text').send(message)
  })

  return app
}
