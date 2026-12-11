# Eventora

Eventora is a MERN workspace for organizations that run free events. Organizers build and publish public landing pages, configure registration fields and ticket categories, and manage participants from a private dashboard.

## Quick start

Requires Node.js 22 or newer, npm, and access to a MongoDB replica set. MongoDB Atlas works, or use the single-node development replica set below from this project directory.

```powershell
npm install
docker compose up -d --wait
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Put the generated value in `JWT_SECRET` in `.env`. Use the default `MONGODB_URI` with the included Docker setup, or replace it with your Atlas connection string. If port 27017 is already in use, use an existing replica set or stop the conflicting local instance before using Compose. The local Docker service binds only to loopback.

| Environment variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Required. Use a replica set or sharded cluster for registration transactions. |
| `JWT_SECRET` | Required. Use a high-entropy secret with at least 32 characters. |
| `CLOUDINARY_URL` | Required for image uploads. Use the server-side Cloudinary environment URL, in the form `cloudinary://API_KEY:API_SECRET@CLOUD_NAME`. |
| `SMTP_URL` | Required for delivered confirmations. Use an SMTP connection URL with URL-encoded credentials, such as `smtps://USER:PASSWORD@HOST:465`. |
| `MAIL_FROM` | Required with SMTP. Use a sender verified by your mail provider. |
| `PORT` | API port, default `4000`. The Vite dev proxy uses `4000`. |
| `TRUST_PROXY_HOPS` | Set to the exact number of trusted reverse proxy hops when deployed behind a proxy. |

```powershell
npm run dev
```

Open [the local workspace](http://127.0.0.1:5173) and create an organization. The logo is optional, so the organizer and attendee workflows can be evaluated before configuring Cloudinary. Confirmations queue in MongoDB and are delivered when SMTP is configured. Never commit `.env`.

Visitors can open [Explore events](http://127.0.0.1:5173/discover) without signing in. Use [Organizer sign-in](http://127.0.0.1:5173/login) to manage events.

### Optional demo data

Set `DEMO_PASSWORD` to a fresh password of at least eight characters and run `npm run seed`. Sign in as `demo@eventora.example` with that password. This seeds 500 sample events and preserves existing demo credentials on subsequent runs. Use a development database. To add the same sample events to an existing organizer account, run npm run seed -- your-email@example.com.

### Production

Run `npm run build`, set `NODE_ENV=production`, and run `npm start`. Express serves the compiled React app and API from the same origin. Terminate TLS at a trusted reverse proxy for the secure session cookie. Use managed MongoDB, Cloudinary, and authenticated SMTP in production.

## Organizer walkthrough

1. Sign up and open **Create event**. Set the times, location, organizer and contact details. Upload a banner or logo if Cloudinary is configured.
2. In **Landing page**, choose a template, accent color and font. Add sections, update their text and images, and use the arrows to reorder them. Select **Preview page** to review the live rendering before publishing.
3. In **Registration form**, add fields and set their requirements. Enter one option per line for choice fields. Keep at least one required email field for confirmation delivery.
4. In **Tickets & capacity**, set the overall limit, registration window and per-category quantities. Save the draft, then publish from its management page.
5. Open the public link in a private window. Choose a free ticket and register. The confirmation view displays the registration ID immediately.
6. Return to the event dashboard. Check seat counts and open a participant's details. Apply filters before exporting CSV. The export includes a JSON column with the original field labels, types and answers so data from earlier form versions is retained.
7. Use the publishing controls to unpublish, close or reopen registration, cancel, or permanently delete the event. Cancellation leaves a visible public cancellation notice. Deletion removes the associated registration records in the same database transaction.

Enter event times in the organizer device's timezone. The server stores UTC instants. Registration stops at the earlier of the event start and the configured deadline. Public dates and times render in the viewer's timezone, and date-based CSV filters use UTC.

## Design and data model

- **Organizations** own events and registrations. The server derives organization identity from the signed, HTTP-only session cookie and scopes each organizer read and write. Passwords are hashed with bcrypt.
- **Events** embed bounded configuration collections for sections, dynamic fields and ticket categories. Stable IDs preserve field and category identity across edits. A readable slug with a random suffix stays stable when the event name changes.
- **Registrations** are separate indexed documents so attendee volume does not grow the event document. They snapshot answers and ticket names. Registration transactions check the event status, window and both seat limits before updating capacity and writing the participant. The public form signature detects schema changes while someone is filling it out.
- **Email delivery** uses a MongoDB-backed queue. A worker claims each queued confirmation with a lease and retries transient failures. The registration succeeds independently of SMTP. Delivery is at least once if a worker crashes after SMTP acceptance and before recording success.
- CSV cells are escaped and spreadsheet formula prefixes are neutralized. Uploaded images are size limited and restricted to JPEG, PNG and WebP.
- Public discovery supports keyword search, category and timing filters, and pagination. Event pages offer three templates including Photo Trail, an image gallery, and a promotional video link.

## Verification

```powershell
npm test
npm run build
npm run smoke
```

The smoke test requires a running local API and replica set. Point `EVENTORA_TEST_URL` at a different development instance if needed. It creates test organizations and one event, checks cross-organization access, publishing and unpublishing, dynamic validation, concurrent attempts at the last seat, participant search and CSV export, then removes the event. Test organization accounts remain. Use a disposable database with SMTP disabled because the smoke test uses reserved example email addresses.

For live-service verification, upload a small image and ensure it loads on the public event page. Then register with a mailbox you control and check that the confirmation contains the registration ID. Credentials are supplied through the environment.

## Project layout

- `client/` - React dashboard, event editor, public page and participant form
- `server/` - Express API, Zod validation, Mongoose models and email worker
- `scripts/smoke.js` - HTTP smoke test for a running instance
- `test/` - capacity and dynamic answer validation tests
