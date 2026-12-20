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
3. Select `notes_app` from the SCHEMAS panel.
4. Open and run `database/schema.sql` to create all required tables.

### Existing Database Migration

If you already have a database, check its tables and columns before running migrations.

- If the `notes` table does not exist, run `database/schema.sql` to create it. Do not run migration 001 afterward.
- If the `notes` table already exists with the original fields, run `001_add_note_fields.sql`.
- If an earlier version of migration 001 was applied without the `trash_token` column, run `003_add_trash_token.sql`.
- Run `002_add_auth_security_fields.sql` if the authentication security fields and tables are missing.

The project includes:

- `001_add_note_fields.sql`: Adds note-related fields, including tags, colours, paper styles, favourites, pins, Trash status, and Trash tokens.
- `002_add_auth_security_fields.sql`: Adds the `token_version` field and creates password-change attempt tables.
- `003_add_trash_token.sql`: Adds the `trash_token` column to databases that are missing it.

Run each migration only when its required changes are missing. Do not run the same migration twice.

### Database Tables

- `users`
- `login_attempts`
- `login_attempt_reservations`
- `password_change_attempts`
- `password_change_attempt_reservations`
- `notes`

Each note belongs to a user through `user_id`.

## Environment Configuration

1. Create a `.env` file in the `backend` folder.
2. Add the following environment variables:

```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=notes_app
JWT_SECRET=your_secret_key
```

3. Update the values according to your local MySQL configuration.
4. Use a strong, private value for `JWT_SECRET`.
5. Never commit your `.env` file to Git. Use `.env.example` as a reference.

## Install Dependencies

```bash
npm install
```

## Run Backend

Start the development server:

```bash
npm run dev
```

The backend runs at:

`http://localhost:5000`

## Build Backend

To check TypeScript compilation:

```bash
npm run build
```

## API Endpoints

Base URL: `http://localhost:5000`

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Log in |
| GET | `/api/auth/me` | Get the authenticated user |
| PATCH | `/api/auth/change-password` | Change password |
| POST | `/api/auth/logout` | Log out |

### Notes

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/notes` | Create a note |
| GET | `/api/notes` | Get user's notes |
| GET | `/api/notes/trash` | Get deleted notes |
| PUT | `/api/notes/:id` | Update a note |
| PATCH | `/api/notes/:id/favourite` | Update favourite status |
| PATCH | `/api/notes/:id/pin` | Update pin status |
| PATCH | `/api/notes/:id/restore` | Restore a note |
| DELETE | `/api/notes/:id` | Move a note to Trash |
| DELETE | `/api/notes/:id/permanent` | Permanently delete a note |

## Note Request Body

The create and update endpoints require all five fields:

- `title` (string)
- `content` (string)
- `tag` (string)
- `color` (string)
- `paperStyle` (string)

Example request body for creating or updating a note:

```json
{
  "title": "Study Notes",
  "content": "Important points for revision",
  "tag": "Study",
  "color": "white",
  "paperStyle": "Plain"
}
```

Use `paperStyle` in the request body. The database column is named `paper_style`.

### Favourite Request

```json
{
  "favourite": true
}
```

### Pin Request

```json
{
  "pinned": true
}
```

Both values must be booleans (`true` or `false`).

### Restore Request

```json
{
  "trashToken": "your-trash-token"
}
```

A valid Trash token is required to restore a note. This ensures that an older restore request cannot affect a newer Trash entry.

### Permanent Delete Request

```json
{
  "trashToken": "your-trash-token"
}
```

A valid Trash token is required to permanently delete a note.

## Authentication and Security

- JWT is stored in an HTTP-only cookie by the backend.
- Protected routes authenticate users through the cookie.
- Logout clears the authentication cookie.
- Passwords are hashed using bcryptjs.
- Password changes invalidate existing sessions using `token_version`.
- Login and password-change attempts are protected by attempt limits.
- Notes are linked to authenticated users.
- Users can only access and manage their own notes.

**Frontend integration:** The frontend must send requests with `credentials: 'include'` and use `/api/auth/me` to check the authenticated session. The frontend cookie-authentication migration is handled separately.

## Trash Management

- Moving a note to Trash generates a unique `trash_token`.
- Restoring a note requires the matching Trash token and clears it after successful restoration.
- Moving the same note to Trash again generates a new token.
- Permanent deletion requires the matching `trashToken`.
- An old token cannot restore or permanently delete a newer Trash entry.

## Note Data

Each note supports:

- Title
- Rich-text content
- Tag
- Colour
- Paper style
- Favourite status
- Pin status
- Trash status
- Created and updated timestamps

## API Testing

API endpoints can be tested using Postman.

Testing areas include:

- User registration and login
- Cookie-based authentication
- Password changes and session invalidation
- Note creation, retrieval, and updates
- Favourite and pin functionality
- Moving notes to Trash and restoring them
- Permanent deletion and Trash token validation
- User-specific note access
