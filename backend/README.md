# Backend Setup

## Technologies

- Node.js
- Express.js
- TypeScript
- MySQL
- JWT Bearer Token Authentication
- bcryptjs
- Pino Logger (planned)

## Database Setup

1. Create a database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your MySQL server.
3. Select the `notes_app` database.
4. Open `database/schema.sql` from the backend directory.
5. Execute the SQL file.

## Database Tables

The application uses the following tables:

- `users`
- `notes`

## Environment Variables

Create a `.env` file in the backend directory and add:

```env
PORT=5000

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=notes_app

JWT_SECRET=replace_with_a_long_random_secret
```

Replace the example values with your actual credentials.

Use a strong, private JWT secret.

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

## Start Production Server

After building the project, run:

```bash
npm start
```

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Log in a user |
| GET | `/api/auth/me` | Get the currently authenticated user |
| PATCH | `/api/auth/change-password` | Change the user's password |
| POST | `/api/auth/logout` | Log out a user |

### Notes

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/notes` | Create a note |
| GET | `/api/notes` | Get the user's notes |
| GET | `/api/notes/trash` | Get trashed notes |
| PUT | `/api/notes/:id` | Update a note |
| PATCH | `/api/notes/:id/favourite` | Favourite or unfavourite a note |
| PATCH | `/api/notes/:id/pin` | Pin or unpin a note |
| PATCH | `/api/notes/:id/restore` | Restore a trashed note |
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

- JWT authentication uses Bearer Tokens.
- Protected routes verify the token sent in the Authorization header.
- Passwords are hashed using bcryptjs.
- Passwords exceeding 72 UTF-8 bytes are rejected.
- Password changes increment the user's `token_version`, invalidating previous tokens.
- Users can access and modify only their own notes.
- JWT tokens expire after one day.
- Logout clears the JWT from the frontend session. Since authentication is stateless, the token remains valid until it expires or its token version becomes invalid.

## Frontend Integration

The frontend communicates with the backend using HTTP requests.

After login, the backend returns a JWT token. The frontend stores it in `sessionStorage`.

For authenticated API requests, include the token in the Authorization header:

```typescript
Authorization: `Bearer ${sessionStorage.getItem('token')}`
```

To check the current user's authentication status, use:

```text
GET /api/auth/me
```

When the user logs out, the frontend removes the token from `sessionStorage`.

## Trash Management

- Deleting a note moves it to Trash.
- Trashed notes can be restored.
- Notes can also be permanently deleted.
- A `trashToken` is required when restoring or permanently deleting a trashed note.
- Deleted notes are no longer available in the active notes list.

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

You can test backend endpoints using Postman or another API testing tool.

Make sure the backend server is running and the MySQL database is connected before testing.