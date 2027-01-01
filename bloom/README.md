# Bloom Diary

A private journal and daily planner.

- `frontend/` — Next.js (App Router), TypeScript, Tailwind CSS, Framer Motion, Lucide
- `backend/` — Express API, TypeScript, Mongoose, MongoDB

## Run it

You need **Node.js 20.9 or newer** and MongoDB in one of these forms: **MongoDB Atlas** (free cloud), **MongoDB Community Server** installed on your computer, or **Docker Desktop**.

**1. Get a database** (choose one)

- **Installed MongoDB:** make sure it is running. The default address in `.env.example` already matches.
- **Docker:** run `docker compose up -d` in the `bloom` folder. The default address matches too.
- **Atlas:** create a free cluster and a database user, allow your IP address, then copy the connection string into `MONGODB_URI` in `backend/.env`. Put `/bloom` before the `?` to name the database.

**2. Start the backend** (first terminal)

    cd backend
    npm install
    cp .env.example .env          # Windows: copy .env.example .env
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

Paste the printed key after `JOURNAL_ENCRYPTION_KEY=` in `.env`, then:

    npm run dev

**3. Start the frontend** (second terminal)

    cd frontend
    npm install
    npm run dev

Open **http://localhost:3000** and create an account.

## How journal privacy works

- The journal password and recovery code are stored only as bcrypt hashes.
- The API refuses to return entries unless this session has unlocked the journal, and the unlock expires after inactivity.
- Titles and text are encrypted in the database (AES-256-GCM). Dates and moods are not.
- Five wrong guesses pause unlocking for five minutes.
- Resetting the password needs the account password **and** the recovery code. Without the code, the only option is erasing the journal.
- This is not end-to-end encryption: whoever runs the server holds the key. **Back up `JOURNAL_ENCRYPTION_KEY`**; without it, entries cannot be read.

## Putting it online

- Build and start each app with `npm run build` and `npm start`.
- Backend: set `NODE_ENV=production`, `FRONTEND_ORIGIN` to the website's exact address, and use HTTPS.
- Frontend: set `API_URL` to the backend's address **before building**.
- If sign-in attempts are limited for everyone at once, adjust `trust proxy` in `backend/src/app.ts` for your host.

## Tests

    cd backend && npm test

This uses the database in `.env` and adds test accounts, so don't point it at real data.

## Not included

- Reminders appear only while the app is open in a browser (no push or email).
- There is no "forgot account password" email; that needs an email service.
