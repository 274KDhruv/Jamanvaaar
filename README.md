# Jamanvaaar

Jamanvaaar is a React website built with Vite and React Router. In production, an Express
server serves the compiled Vite frontend, handles the booking enquiry API and sends accepted
enquiries through the Hostinger business mailbox.

## Requirements

- Node.js 22.12 or newer (use the 22.x runtime on Hostinger)
- npm
- Hostinger SMTP mailbox settings for real email delivery

## Local development

1. Install dependencies:

   ```sh
   npm ci
   ```

2. Create a local environment file:

   ```sh
   cp .env.example .env
   ```

   On Windows PowerShell, use `Copy-Item .env.example .env`. Replace the SMTP password
   placeholder in `.env` with the mailbox password. Never commit `.env` or put SMTP values
   in `VITE_` variables.

3. Run the Express API in one terminal:

   ```sh
   npm run server
   ```

4. Run Vite in another terminal:

   ```sh
   npm run dev
   ```

   Vite proxies `/api` requests to the local Express server on port 3000. The API process
   reads `.env`; the Vite frontend does not receive SMTP credentials.

The local API can be started without sending real email only when tests inject a mock
transporter. A normal local booking submission uses the configured SMTP account and sends a
real message.

## Environment variables

Copy `.env.example` for local development. In production, configure these as server-side
environment variables in Hostinger's application settings:

| Variable | Purpose |
| --- | --- |
| `PORT` | Listening port assigned by the hosting platform; defaults to `3000` locally. |
| `TRUST_PROXY_HOPS` | Number of known reverse-proxy hops trusted by Express. Defaults to `0`; set only after verifying Hostinger's proxy chain. |
| `SMTP_HOST` | Hostinger SMTP hostname, normally `smtp.hostinger.com`. |
| `SMTP_PORT` | SMTP port supplied by Hostinger, normally `465`. |
| `SMTP_SECURE` | `true` for implicit TLS on port 465. |
| `SMTP_USER` | Authenticated mailbox address. |
| `SMTP_PASS` | Mailbox password. Keep this secret and server-side only. |
| `CONTACT_FROM` | Sender address; must match `SMTP_USER`. |
| `CONTACT_TO` | Business inbox receiving booking enquiry emails. |

The example file contains placeholders only. Do not copy SMTP credentials into source code,
the frontend bundle, Git, or client-visible environment variables.

## Build, test and lint

```sh
npm run build
npm test
npm run lint
```

Tests use a mocked email transporter and do not send real email. To run the production server
locally, build first and then run:

```sh
npm start
```

The server exposes `GET /api/health`, handles `POST /api/booking`, and serves the files in
`dist`. SMTP acceptance means the SMTP server accepted the message; it does not guarantee
final inbox placement.

## Hostinger Express deployment

Keep the application on the Express/Node.js deployment path. The Vite preset produces static
files and does not run the Express API server.

Configure the Hostinger application to:

1. Use the repository root as the application root and the `main` branch (or the approved
   feature branch during staging).
2. Select Node.js 22.x with Node 22.12 or newer.
3. Install production and build dependencies from `package-lock.json` (for example,
   `npm ci`).
4. Run `npm run build` as the build command.
5. Run `npm start` as the application start command. This starts `server/index.js` and binds
   to `0.0.0.0` using the assigned `PORT`.
6. Configure all environment variables from the table above in Hostinger's server-side
   application settings, then restart/redeploy the application.
7. Verify the app can reach `smtp.hostinger.com` on the configured port. Keep SMTP TLS
   certificate verification enabled.
8. Check `https://jamanvaaar.com/api/health` after deployment. It returns only a generic
   health status.

The Express server serves `dist` itself; do not configure this as a static-only deployment
whose runtime discards the Node process. If the Hostinger Express preset asks for an entry
file, use `server/index.js`; if it asks for a start command, use `npm start`. Verify the
exact field names, working directory, build lifecycle, persistent-process behavior and
reverse-proxy configuration in the Hostinger panel because those are account/platform
settings not represented in this repository.

`TRUST_PROXY_HOPS` defaults to `0`. Set it to the exact number of trusted proxies only after
Hostinger confirms its proxy chain; do not use unrestricted forwarded-header trust. The
booking rate limiter uses in-memory state, so it is per process and resets on restart. If
the app is scaled to multiple instances, configure a shared rate-limit store before relying
on the limit across instances.

## Troubleshooting

- **Server exits during startup:** Confirm all SMTP variables are present and that
  `CONTACT_FROM` matches `SMTP_USER`. Error output names missing settings but does not print
  their values.
- **Booking email returns an error:** Check the Hostinger SMTP hostname, port, secure mode,
  mailbox credentials, outbound SMTP access and server logs. The website intentionally
  returns a generic error and does not expose SMTP responses.
- **Direct frontend route fails:** Confirm Express is running and `dist/index.html` exists
  after `npm run build`. The server's SPA fallback serves the frontend for direct route
  loads while keeping `/api` responses as JSON.
- **Rate limiting groups visitors unexpectedly:** Verify the actual Hostinger reverse-proxy
  hop count before setting `TRUST_PROXY_HOPS`; do not trust arbitrary forwarded headers.
- **Health endpoint succeeds but emails fail:** Health reports application availability
  only; it does not test SMTP credentials or send email.

## Privacy-policy follow-up

The booking form now sends enquiry data to the business inbox through Hostinger SMTP. The
privacy page was updated to describe that route and does not state a new retention period.
The business owner should confirm the actual mailbox retention/deletion process and review
the existing claims about WhatsApp confirmations, reminders, future invitations, access
restrictions, deletion timelines and rights-request response times before relying on them as
current practice. The website does not automatically implement those communications,
mailbox-retention or rights-request policies.
