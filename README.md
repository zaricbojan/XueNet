# XueNet

A university-focused social platform for international and exchange students in China. XueNet enables users to discover campus channels, share posts, bookmark useful content, and manage moderator workflows.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Requirements](#requirements)
- [Local Setup](#local-setup)
- [Environment Configuration](#environment-configuration)
- [Run Locally](#run-locally)
- [ngrok Preview](#ngrok-preview)
- [Features](#features)
- [API Overview](#api-overview)
- [Roles and Permissions](#roles-and-permissions)
- [Troubleshooting](#troubleshooting)
- [Useful Commands](#useful-commands)

---

## Tech Stack

- Frontend: React 18 + Vite + Tailwind CSS
- Backend: Node.js + Express
- Database: PostgreSQL
- File Uploads: Cloudinary
- Auth: JWT + bcrypt

## Project Structure

```text
xuenet/
├── client/                  # React frontend
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.js
├── server/                  # Express backend
│   ├── src/
│   │   ├── config/          # DB and Cloudinary setup
│   │   ├── middleware/      # JWT auth, RBAC, uploads
│   │   ├── migrations/      # DB schema + seeding
│   │   └── routes/          # REST API endpoints
│   ├── package.json
│   └── .env.example
└── README.md
```

## Requirements

- Node.js 18+ installed
- PostgreSQL installed and running
- `npm` available
- Cloudinary account for file uploads
- Optional: `ngrok` for public tunneling and external testing

## Local Setup

### 1. Create the database

```powershell
cd ..\xuenet\server
createdb xuenet
```

### 2. Configure the backend

```powershell
cd server
copy .env.example .env
```

Open `server\.env` and set the following values:

- `DATABASE_URL` = PostgreSQL connection string
- `JWT_SECRET` = secret phrase for JWT token signing
- `JWT_EXPIRES_IN` = token expiry (recommended `7d`)
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

### 3. Install dependencies

```powershell
cd server
npm install
cd ..\client
npm install
```

### 4. Prepare the database

```powershell
cd server
npm run migrate
```

This will create schema tables and seed initial university data.

## Run Locally

### Start the backend

```powershell
cd server
npm run dev
```

The backend runs on:

- `http://localhost:5001`

### Start the frontend

```powershell
cd ..\client
npm run dev
```

The frontend runs on:

- `http://localhost:3000`

The React app forwards `/api` calls to the backend at `http://localhost:5001`.

## Environment Configuration

The backend uses `server\.env`. Example values:

```env
PORT=5001
DATABASE_URL=postgresql://postgres:password@localhost:5432/xuenet
JWT_SECRET=your_jwt_secret_here
JWT_EXPIRES_IN=7d
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

> Note: `server/src/index.js` is configured to use port `5001` by default, matching `client/vite.config.js` proxy settings.

## ngrok Preview

### Option 1: Expose the frontend

This is the recommended way to share the full app quickly.

```powershell
ngrok http 3000
```

Open the generated public URL in your browser.

If you see CORS or host validation issues, update `client/vite.config.js`:

```js
allowedHosts: ['.ngrok.io']
```

### Option 2: Expose the backend

Use this when you need a public API endpoint only.

```powershell
ngrok http 5001
```

Then use the generated URL with the `/api` routes.

### ngrok Notes

- Frontend: port `3000`
- Backend: port `5001`
- Vite proxy forwards `/api` to the backend automatically
- If your ngrok host changes, update `allowedHosts` in `client/vite.config.js`

## Features

### Core user flows

- Register and log in
- Complete university onboarding
- View and edit user profile

### Content interaction

- Browse a personalized feed
- Read detailed posts
- Search universities
- Subscribe to channels
- Bookmark useful posts

### Moderator / admin actions

- Create channels
- Publish posts with file uploads
- Request and approve moderator access
- Manage platform roles and content

## API Overview

Key backend endpoints:

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create a new user |
| POST | `/api/auth/login` | Get JWT for authentication |
| POST | `/api/auth/onboarding` | Choose a university |
| GET | `/api/auth/me` | Get current user data |
| GET | `/api/universities` | List available universities |
| GET | `/api/posts` | Fetch feed posts |
| GET | `/api/posts/:id` | Get single post details |
| POST | `/api/posts` | Create new post (mod/admin) |
| GET | `/api/channels` | List channels |
| POST | `/api/channels` | Create a channel (mod/admin) |
| POST | `/api/channels/:id/subscribe` | Subscribe/unsubscribe |
| GET | `/api/bookmarks` | User bookmarks |
| POST | `/api/bookmarks/:postId` | Toggle bookmark |
| PUT | `/api/users/profile` | Update profile |
| GET | `/api/users/moderators` | List moderators |
| POST | `/api/admin/request-moderator` | Ask for moderator role |
| GET | `/api/admin/moderator-requests` | Admin view pending requests |
| PUT | `/api/admin/moderator-requests/:id` | Approve/reject requests |

## Roles and Permissions

- `student` — default role after registration
- `moderator` — can create channels and posts, upload files
- `admin` — can approve/reject moderator requests and manage content

## Troubleshooting

- If the frontend cannot reach `/api`, confirm the backend is running on `http://localhost:5001`.
- If ngrok fails, make sure `client/vite.config.js` allows the ngrok host.
- If Cloudinary uploads fail, verify Cloudinary credentials in `server/.env`.
- If migrations fail, confirm PostgreSQL is running and `DATABASE_URL` is correct.

## Useful Commands

```powershell
# Backend
cd server
npm install
npm run migrate
npm run dev

# Frontend
cd ..\client
npm install
npm run dev
```

---

Built for local development, team preview, and easy external testing with ngrok.