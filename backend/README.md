# Backend Setup

## Technologies

- Node.js
- Express.js
- TypeScript
- MySQL
- JWT Authentication
- HTTP-only Cookie Authentication
- bcryptjs

## Database Setup

1. Create a database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your MySQL server.
3. Select the `notes_app` database.
4. Run the SQL migration files in the following order:

   - `001_create_tables.sql`
   - `002_add_password_change_attempts.sql`
   - `003_add_trash_token.sql`
   - `004_improve_password_change_reservations.sql`

**Important:** Run each migration only once. Migration `004` adds the password-change reservation fields and backfills missing Trash tokens for existing deleted notes. Do not run it again if it has already been applied.

## Database Tables

The application uses the following tables:

- `users`
- `login_attempts`
- `login_attempt_reservations`
- `password_change_attempts`
- `password_change_attempt_reservations`
- `notes`

## Environment Variables

Create a `.env` file in the backend directory and add the following variables:

```env
PORT=5000

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=notes_app

JWT_SECRET=your_secret_key
```

Replace `your_mysql_password` and `your_secret_key` with your actual values.

For production, use HTTPS and configure `NODE_ENV=production` so the authentication cookie uses the secure setting.

## Installation

Install the project dependencies:

```bash
npm install
```

## Run the Backend

Start the development server:

```bash
npm run dev
```

The backend will run at:

```text
http://localhost:5000
```

## Build

To compile the TypeScript code:

```bash
npm run build
```

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Log in a user |
| GET | `/api/auth/me` | Get the currently authenticated user |
| POST | `/api/auth/change-password` | Change the user's password |
| POST | `/api/auth/logout` | Log out the user |

### Notes

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/notes` | Create a note |
| GET | `/api/notes` | Get the user's notes |
| GET | `/api/notes/trash` | Get trashed notes |
| PUT | `/api/notes/:id` | Update a note |
| PATCH | `/api/notes/:id/favourite` | Favourite or unfavourite a note |
| PATCH | `/api/notes/:id/pin` | Pin or unpin a note |
| POST | `/api/notes/:id/restore` | Restore a trashed note |
| DELETE | `/api/notes/:id` | Move a note to Trash |
| DELETE | `/api/notes/:id/permanent` | Permanently delete a note |

Protected endpoints require an authenticated user.

## Note Request Body

A note can contain the following fields:

```json
{
  "title": "My Note",
  "content": "Write your note here",
  "tag": "Study",
  "color": "#FFFFFF",
  "paperStyle": "plain"
}
```

The `paperStyle` field controls the note's paper appearance.

## Authentication and Security

- JWT authentication is handled through an HTTP-only cookie.
- Protected routes verify the authentication cookie.
- Logout clears the authentication cookie.
- Passwords are hashed using bcryptjs.
- Password changes increment the user's `token_version`, invalidating existing sessions.
- Login and password-change attempts are limited to help prevent repeated unauthorized attempts.
- Users can access and modify only their own notes.
- Password-change reservations are tracked to handle concurrent requests safely.

## Frontend Integration

The frontend communicates with the backend using HTTP requests.

For authenticated API requests, include:

```typescript
credentials: 'include'
```

This allows the browser to send the HTTP-only authentication cookie with requests.

To check the current user's authentication status, use:

```text
GET /api/auth/me
```

The frontend should rely on the backend response to determine whether a user is authenticated. The JWT is stored in an HTTP-only cookie and is not accessed directly through frontend JavaScript.

## Trash Management

- Deleting a note moves it to Trash.
- Trashed notes can be restored.
- Notes can also be permanently deleted.
- A `trashToken` is required when restoring or permanently deleting a trashed note.
- Existing deleted notes receive tokens through the database migration.

## Note Data

Notes support:

- Title and content
- Tags
- Note colors
- Paper styles
- Favourite status
- Pin status
- Trash and restore functionality

## API Testing

You can test the backend endpoints using Postman or another API testing tool.

Make sure the backend server is running and the MySQL database is connected before testing.