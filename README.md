# Cuzzo

Cuzzo is a mobile-first social discovery app that helps people discover, connect, and chat with potential matches. The experience is built around a simple flow: create an account, complete a profile, browse people to swipe on, form matches, and start conversations in real time.

## Overview

This project contains both the frontend and backend for Cuzzo:

- Frontend: React + Vite + React Router
- Backend: Node.js + Express + MongoDB + Socket.IO
- Authentication: JWT-based login and registration
- Media handling: profile photo upload and cropping
- Real-time features: instant messaging, typing indicators, and unread chat notifications

## Main Features

### 1. User authentication
- Register a new account
- Registration requires a unique, case-insensitive username of 3–20 ASCII letters and numbers, including at least one letter and one number
- Change usernames in Settings at most once every three calendar months; existing accounts can claim their first username immediately
- Log in securely with email and password
- Verify your email before logging in; request a replacement link from the login page
- Request a password reset link from Settings or the login page; links expire after 15 minutes and can be used once
- Protected routes for authenticated users only
- Sign-in tokens slide forward up to 7 days while in use, with a 30-day maximum session age and a 30-minute idle logout

### 2. Profile setup and editing
- Complete profile details after registration
- Edit personal information such as name, bio, phone, about me, and preferences
- Verify a phone number by SMS for a complete profile; verification can be completed later
- Swipe profiles show an email-verified badge; phone verification is also required for verified-only discovery
- Select a country and its ISO state or region subdivisions during registration and profile editing; countries without subdivisions use Other
- Add an optional city in either profile form; changing country or a previously selected state clears an outdated city
- Upload and crop a profile photo

### 3. Swipe-based discovery
- Browse other users in a Tinder-style card interface
- Like or pass on profiles
- Automatically detect mutual likes and create a match

### 4. Matching system
- View your matches from the Matches section
- A badge shows unseen matches and clears after they are displayed
- Start a conversation directly from a match
- Keep track of ongoing conversations

### 5. Real-time chat
- Send and receive messages instantly
- See typing indicators while the other person is composing a message
- Receive unread message notifications and chat previews
- Open Safety in a conversation for chat guidelines, including money and privacy precautions
- Turn message sounds on or off in Settings. Sounds require message notifications to be enabled, an open signed-in app, and browser audio permission (a tap or key press may be needed)
- Navigate between chats and the active conversation view

### 6. Location-aware matching
- Profiles are prioritized based on shared country and state
- Users can discover people near them more easily

### 7. Modern UI experience
- Clean mobile-first layout
- Bottom navigation bar
- Logout confirmation modal
- Responsive profile and chat screens
- Install Cuzzo from the landing page on supported phones, tablets, and computers
- Administrators can enable maintenance mode and set a public message in Admin Settings. Visitors see a maintenance page that checks availability every 30 seconds; signed-in admins retain access.

### 8. Account deactivation
- Settings asks for a reason before deactivating the account.
- Deactivated accounts are hidden from discovery and can be reactivated by logging in.
- Reasons are stored privately in the user's MongoDB document as deactivation history.

## Tech Stack

### Frontend
- React 19
- Vite
- React Router DOM
- Axios
- Framer Motion
- React Icons
- Socket.IO client
- React Toastify

### Backend
- Node.js
- Express
- MongoDB with Mongoose
- JWT authentication
- Socket.IO
- Multer + Cloudinary support for uploads
- bcryptjs for password hashing

## Project Structure

```text
cuzzo-frontend/
├── src/
│   ├── components/
│   ├── context/
│   ├── pages/
│   ├── utils/
│   └── App.jsx
├── public/
├── package.json
└── vite.config.js

cuzzo-backend/
├── middleware/
├── models/
├── routes/
├── uploads/
├── server.js
└── package.json
```

## Getting Started

### Backend wake-up

`GET` and `HEAD` requests to `/health` and `/api/health` are unauthenticated, database-independent process health checks, including during maintenance. The frontend calls `/health` in the background on startup. A successful response does not guarantee that MongoDB is available.

To keep a deployed service warm, configure an UptimeRobot HTTP(s) monitor for `https://cuzzo-backend.onrender.com/health` at a 5-minute interval. This can reduce cold starts, but does not guarantee uptime or a response under 200 ms; a stopped Render instance must still start before it can respond.

### 1. Install dependencies

From the frontend folder:

```bash
npm install
```

From the backend folder:

```bash
cd cuzzo-backend
npm install
```

### 2. Configure environment variables

Create a `.env` file inside the backend folder with values similar to:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/cuzzo
JWT_SECRET=your_super_secret_key
FRONTEND_URL=http://localhost:5173
RESEND_API_KEY=your_resend_api_key
FROM_EMAIL=noreply@cuzzo.com.ng
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
TWILIO_API_KEY_SID=your_twilio_api_key_sid
TWILIO_API_KEY_SECRET=your_twilio_api_key_secret
TWILIO_VERIFY_SERVICE_SID=your_twilio_verify_service_sid
```

Email verification and password reset require a Resend API key and a sender address verified with Resend. Set `FRONTEND_URL=https://www.cuzzo.com.ng` and `APP_URL=https://www.cuzzo.com.ng` in the Render environment dashboard. Email links use `FRONTEND_URL`, then `APP_URL`, and default to `https://www.cuzzo.com.ng`. For local development, set `FRONTEND_URL=http://localhost:5173`. Registration creates an unverified account even if delivery fails; the user can request another verification email from the login page.

### Admin panel

Set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 12 characters and at most 72 UTF-8 bytes in the backend `.env` or hosting environment, along with `MONGODB_URI` and a strong `JWT_SECRET`. On database connection the server creates one separate admin account if none exists; changing these variables later does not change an existing admin's credentials. Remove the bootstrap credentials after the account is created. Never put them in the frontend environment or commit real values.

To explicitly create or replace the admin credentials, run `node scripts/seedAdmin.js` from `cuzzo-backend` with `MONGODB_URI`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` configured. Updating an existing admin revokes its active admin sessions. If MongoDB SRV DNS resolution fails, `MONGO_DNS_SERVER` may be set to a trusted resolver for this script.

To test, restart the backend, open `/admin/login`, and sign in with those credentials. In **Users**, choose a test member, select **Ban**, enter a reason, and confirm. Verify the member can no longer sign in, then use **Unban** to restore access. Admin sessions expire after 12 hours and logout revokes the current session.

In **Settings**, turn off **Allow new signups**, confirm, and save. Registration will show the paused state while existing members can still log in. Turn it back on and save to resume registration. On startup, the signup setting is initialized from the previous admin setting if one exists.

Settings use UTC for dashboard day boundaries. Pausing notifications stops new notification emails and holds pending notification jobs; verification and password-reset emails continue. Existing verification email deliveries logged before this feature cannot be resent from Email Logs. Admin deletion removes related database records and verifiably owned private documents; other uploaded files without reliable ownership information are retained for manual cleanup. Audit records are retained for accountability.

Notification emails require `RESEND_API_KEY`, a Resend-verified `FROM_EMAIL`, `FRONTEND_URL`, and `JWT_SECRET`. Members can control each email category in Settings or unsubscribe via the email footer. Messages and matches are skipped while the recipient is online or was active within five minutes, and each type is limited to one every 15 minutes. Message emails include at most the first 60 characters; view-once photos are not previewed. Matched profile views are batched every six hours, excluding incognito and blocked viewers. New-joiner digests run at 9 AM Africa/Lagos for members inactive for at least 24 hours, using the same city or optional coordinates within 50 km. Vibe scores use shared interests, location, age, and recent activity.

The worker stores jobs and delivery logs in MongoDB, retries failures up to three times, and runs only while the backend is running. Existing jobs in the previous `EmailNotification` collection are retained but are not sent by the new worker; they lack the sender details required by the new templates.

To preview the four sample subjects without sending, run `npm run test:emails -- --to you@example.com` from `cuzzo-backend`. Add `--send` and confirm interactively to deliver the samples to your own address. Sample links use fictional user IDs.

Human support requests are saved and emailed to `support@cuzzo.com.ng` using the same Resend configuration. Use a verified sender that can send to this address. If email delivery fails, the request remains saved and the user is asked to retry or contact support directly.

The admin panel includes moderation, report review, support tickets, analytics, blocked-word management, and in-app broadcasts. Support replies go to the authenticated account linked when the ticket was submitted; otherwise they go to its supplied email address. Profile bio and chat content matching blocked words, phone numbers, or social handles is flagged for review, not blocked. Automatically generated reports do not store message text.

Admin sidebar badges show unseen pending reports, open support tickets, and today's new users. Opening the corresponding page marks those items seen for the admin panel without changing their status; this state is shared by admins. The bell shows the full pending/open/today totals, and Safety shows all pending auto-flags. Counts refresh every 30 seconds and on window focus. Days use UTC.

Analytics are grouped by UTC day. Daily login and next-day retention tracking begins when this version is deployed; earlier login history is unavailable. Members can open the notification bell to read support replies and broadcasts. Marking an item read clears its unread count.

Notification, verification, and password reset emails load the Cuzzo logo from `https://www.cuzzo.com.ng/cuzzo-logo.png`; it must be publicly accessible for email clients to display it. Some email clients block images until recipients allow them.

### Launch database cleanup

The manual cleanup removes **all non-admin users**, not only seed accounts, and preserves admin accounts and audit data. From `cuzzo-backend`, run `node scripts/cleanForLaunch.js` to inspect the configured `MONGODB_URI` database and counts without deleting anything. The server and admin seed also accept the legacy `MONGO_URI` if `MONGODB_URI` is unset; the cleanup script requires `MONGODB_URI`. Review the database name, every collection, and any blockers before proceeding. Ambiguous protected data still blocks cleanup.

If Node cannot resolve the MongoDB SRV record, optionally set `MONGO_DNS_SERVER` to a trusted DNS server address before running the script; this affects only the cleanup process.

Stop the app and workers and take a full database backup before running `node scripts/cleanForLaunch.js --confirm DELETE_ALL_USERS`. The script first writes `scripts/backup-before-cleanup-[timestamp].json` containing counts and user email addresses, but **not** the documents needed to restore the database. Backup files are ignored by Git; store and handle them securely. The script rechecks its plan before deletion and verifies remaining user data afterward, but a failure during deletion may leave a partially cleaned database. It preserves configuration and unrelated records. Local uploads and cloud-stored media are not deleted.

Confirmed cleanup checks for a locally running backend, not Atlas connection counts. `--force` bypasses only that local check, not confirmation, backup, or other safety checks. On Windows the check identifies the API through a local listening port; on Linux it identifies the backend process. Check remote servers and workers manually: neither the local check nor `--force` stops them, and a server can start after the check.

Create a Twilio Verify service with SMS enabled and configure its geographic permissions and fraud protections. Phone numbers must include a country code in E.164 format. Twilio may charge for verification messages; trial accounts can only send to approved recipients. Verification proves access to a number, not identity or legal ownership. The application limits sends per account and IP and limits code attempts; configure shared rate limiting and Twilio fraud controls for multi-instance deployments.

Production builds use `https://cuzzo-backend.onrender.com/api` for all frontend domains. For local development, set the backend origin in a frontend `.env` file:

```env
VITE_API_URL=http://localhost:5000
```

The Vercel domain configuration serves `www.cuzzo.com.ng` as the primary domain and redirects `cuzzo.com.ng` to it; the manifest's start URL and scope match the primary origin. The old Vercel hostname redirects to the primary domain. Production MongoDB is configured on the backend host with `MONGODB_URI` (or legacy `MONGO_URI`), not in the frontend.

Sign-in, registration, and password reset use Cloudflare Turnstile by default. Set `VITE_TURNSTILE_SITE_KEY` for the frontend build and `TURNSTILE_SECRET_KEY` in the backend environment. Vite exposes `VITE_` variables to the browser, so keep the secret only on the backend. Configure the widget's allowed hostnames in Cloudflare; if the backend runs on Render, set the secret on Render rather than only on Vercel. For local development, set the site key in the frontend `.env` and the secret in `cuzzo-backend/.env`. Admins can temporarily disable verification from Admin → Settings; the MongoDB setting defaults to enabled, is checked dynamically by the frontend and backend, and each change appears in Admin Activity.

When enabled, `POST /api/auth/login`, `POST /api/auth/register`, and `POST /api/auth/forgot-password` require a fresh `turnstileToken` in the request body (the `cf-turnstile-response` field is also accepted). A missing token returns `400` with `Turnstile token required`; failed verification returns `403` with `Turnstile verification failed`. Tokens are single-use and must be obtained from the widget. When the Admin kill switch is off, those endpoints skip verification and do not require a token.

### Sessions and privacy pages

User sessions use a 7-day sliding token lifetime, end after 30 minutes without activity, and cannot exceed 30 days from sign-in. Activity is based on mouse movement, clicks, key presses, wheel actions, and touch input; scrolling is not counted. An active-session heartbeat updates the server-side session without counting as user activity.

Chat wallpaper, bubble color, and font size are saved to the member account; the app theme is stored in browser storage. Admins can use Maintenance Mode to temporarily limit app access and the Turnstile kill switch to temporarily disable verification. Both controls are available without a deployment; Turnstile is enabled by default and its setting is stored in MongoDB.

The public `/privacy` and `/terms` pages explain data handling, retention and deletion, 18+ eligibility, session rules, and applicable privacy rights under the Nigeria Data Protection Act and other laws. `/cookies` explains essential browser storage, account preferences, and optional-content choices. Cookie choices are available on the landing page and in Settings. Optional Pravatar profile placeholders load only when accepted; otherwise local placeholders are used. Cuzzo is for adults 18 and older; minors must not use the service.

### 3. Start the backend

```bash
cd cuzzo-backend
npm run dev
```

### 4. Start the frontend

In a separate terminal:

```bash
npm run dev
```

Then open the local Vite URL shown in the terminal.

For installation, deploy over HTTPS (or use localhost for development). Supported browsers may show an install prompt; on iPhone or iPad, use Safari’s Share > Add to Home Screen. Install options vary by browser. Installation does not provide offline support.

The backend creates the partial unique username index before accepting registration or username changes. MongoDB credentials must allow index creation; existing username values, if any were added outside the application, must be normalized and unique before deployment. Availability checks are advisory: the index is the final authority when usernames are claimed.

## Core User Flow

1. Open the landing page
2. Register or log in
3. Complete the profile setup
4. Browse profiles on the swipe page
5. Like or pass on profiles
6. If both users like each other, a match is created
7. Open the match/chat flow and start sending messages

## Key Screens

### Landing page
- Intro screen for first-time users
- Entry point to login or register

### Register page
- Collects name, email, password, age, gender, preferences, and location
- Supports country and state dropdown selection

### Complete profile page
- Helps users finish their account setup before swiping

### Swipe page
- Displays candidate profiles in a card stack
- Lets users like or pass
- Reloads profiles without changing swipes; confirmed pass resets leave likes, matches, and chats intact
- Shows gender and preference information

### Profile page
- Displays current profile details
- Allows editing personal information and preferences
- Supports profile image upload and cropping

### Matches page
- Shows the current list of mutual matches

### Chat page
- Shows one-on-one conversation history
- Supports real-time messaging and typing states

## Backend Processes

The backend handles:
- User registration and login
- JWT-based auth verification
- Swipe actions and match creation
- Match listing and chat initialization
- Message storage and retrieval
- Real-time chat with Socket.IO
- Profile photo upload handling

## API Highlights

### Authentication
- POST /api/auth/register
- POST /api/auth/login

### Users and discovery
- GET /api/users
- POST /api/swipe
- POST /api/users/reset-swipes

### Matches and chats
- GET /api/matches
- POST /api/chats/start
- GET /api/chats
- GET /api/messages/:userId

### Profile management
- GET /api/profile/me
- PUT /api/profile/update
- POST /api/profile/upload

## Notes

- The app is currently designed as a local development project and uses localhost endpoints by default.
- Profile images are uploaded through the backend and can be stored locally or via Cloudinary depending on your configuration.
- The swipe experience is intentionally simple and mobile-first for quick interaction.

## Build

To create a production build of the frontend:

```bash
npm run build
```

## Future Improvements

Possible enhancements include:
- email verification
- push notifications
- improved match recommendations
- moderation tools
- richer profile preferences and filters

