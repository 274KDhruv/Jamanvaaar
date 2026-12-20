import { lookup } from 'node:dns/promises'
import net from 'node:net'
import nodemailer from 'nodemailer'

export function createSmtpTransport(
  smtp,
  { lookupHost = lookup, createTransport = nodemailer.createTransport } = {}
) {
  async function createResolvedTransport() {
    const { address, family } = await lookupHost(smtp.host, { family: 4 })
    if (family !== 4 || !net.isIPv4(address)) {
      throw new Error('SMTP hostname did not resolve to an IPv4 address.')
    }

    return createTransport({
      host: address,
      port: smtp.port,
      secure: smtp.secure,
      auth: {
        user: smtp.user,
        pass: smtp.pass
      },
      requireTLS: !smtp.secure,
      tls: {
        servername: smtp.host,
        rejectUnauthorized: true
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000
    })
  }

  return {
    async sendMail(message) {
      const transport = await createResolvedTransport()
      return transport.sendMail(message)
    },
    async verify() {
      const transport = await createResolvedTransport()
      return transport.verify()
    }
  }
}
