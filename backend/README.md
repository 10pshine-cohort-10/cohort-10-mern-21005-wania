# Backend Setup

## Database Setup

1. Create a fresh database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your server.
3. Select `notes_app` from the SCHEMAS panel.
4. Open the `database/schema.sql` file.
5. Run the complete SQL script to create the required tables.

The schema creates the following tables:

- `users` - Stores registered user details.
- `notes` - Stores users' notes and related information, including their current version.

## Database Connection

The backend uses two separate MySQL connection pools connected to the same database:

- `database.ts` - Handles authentication and user profile operations.
- `notesDatabase.ts` - Handles notes operations.

Each pool allows one database connection, keeping authentication and notes operations separate.

## MySQL Public Key Configuration

The backend uses the MySQL RSA public key for authentication when connecting without SSL/TLS using `caching_sha2_password`.

Each developer must provide their own MySQL public key.

1. Start your MySQL server.
2. Open MySQL Workbench and connect to your server.
3. Run the following SQL query:

   ```sql
   SHOW STATUS LIKE 'Caching_sha2_password_rsa_public_key';
   ```

4. Copy the returned public key, including the `BEGIN PUBLIC KEY` and `END PUBLIC KEY` lines.
5. Create a `certs` folder in the backend root directory.
6. Create a file named `public_key.pem` inside the `certs` folder.
7. Paste the copied public key into this file and save it.

The expected file structure is:

```text
backend/
├── certs/
│   └── public_key.pem
├── database/
├── src/
├── .env
└── package.json
```

The `certs` folder is excluded from Git because the public key is specific to the local MySQL setup. Do not upload it to the repository.

Make sure the public key file is available before starting the backend.

## Environment Configuration

1. Create a `.env` file in the backend root directory.
2. Copy the contents of `.env.example` into `.env`.
3. Update the values according to your local configuration.

```env
PORT=5000

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=notes_app
DB_PUBLIC_KEY_PATH=certs/public_key.pem

JWT_SECRET=your_unique_secure_secret
```

Use your own MySQL password and a strong, randomly generated JWT secret.

The `DB_PUBLIC_KEY_PATH` variable specifies the location of your local MySQL public key file.

**Important:** If you generate a new `JWT_SECRET`, existing login tokens will no longer be accepted, and users will need to log in again.

## Install Dependencies

Open the backend folder in the terminal and run:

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

The server checks the MySQL connection before starting.

## Build and Start

To compile the TypeScript code:

```bash
npm run build
```

To start the compiled backend:

```bash
npm start
```

Run the build command before starting the compiled version.

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Log in a user |
| GET | `/api/auth/me` | Get the currently authenticated user's details |

Signup and login are public endpoints. The `/api/auth/me` endpoint requires a valid Bearer token.

After successful login, the server returns a JWT token that expires after one day.

### Login Rate Limiting

The login endpoint allows up to 5 failed login attempts (401 responses) per IP address within a 15-minute window.

Successful login requests are removed from the count after they finish. However, concurrent requests may temporarily count toward the limit while they are being processed.

If the limit is reached, further login requests are rejected with status code `429` until the window expires.

The rate limit is stored in memory and resets when the backend server restarts.

Users accessing the backend from the same IP address share the same rate limit. IPv6 addresses are counted separately.

Login attempts may still count if the client disconnects before the response is completed.

### Password Validation

Passwords must not exceed 72 bytes. Passwords exceeding this limit are rejected during signup and login.

Login responses use the following status codes:

- `200` - Login successful.
- `400` - Missing fields or password exceeds 72 bytes.
- `401` - Invalid email or password.
- `429` - Too many login requests.
- `500` - Unexpected server error.

### Notes

All notes endpoints require authentication using a Bearer token.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/notes` | Create a note |
| GET | `/api/notes` | Get active notes |
| GET | `/api/notes/trash` | Get trashed notes |
| PUT | `/api/notes/:id` | Update a note |
| PATCH | `/api/notes/:id/favourite` | Set note favourite status |
| PATCH | `/api/notes/:id/pin` | Set note pin status |
| PATCH | `/api/notes/:id/restore` | Restore a note from trash |
| DELETE | `/api/notes/:id` | Move a note to trash |
| DELETE | `/api/notes/:id/permanent` | Permanently delete a note |

### Create and Update Notes

Creating a note requires the following JSON fields:

```json
{
  "title": "My Note",
  "content": "<p>Note content</p>",
  "tag": "Study",
  "color": "blue",
  "paperStyle": "Lined"
}
```

All five fields must be strings. The title cannot be empty, but content and metadata fields can be empty.

The maximum supported lengths are:

- Title: 255 characters.
- Tag: 100 characters.
- Color: 50 characters.
- Paper style: 50 characters.

The JSON request body has a default size limit of 100 KB. Requests exceeding this limit return `413 Payload Too Large`. The limit applies to the complete JSON body, not just the note content.

Updating a note requires the same fields along with its current version:

```json
{
  "title": "My Updated Note",
  "content": "<p>Updated content</p>",
  "tag": "Study",
  "color": "blue",
  "paperStyle": "Lined",
  "version": 1
}
```

### Pagination

The active notes and trash endpoints support pagination.

- Each page returns up to 20 notes.
- The default page is 1.
- Use the `page` query parameter to request another page.
- Missing or non-numeric page values default to page 1.
- Negative or non-integer page values return `400`.

Examples:

```http
GET /api/notes?page=1
GET /api/notes?page=2
GET /api/notes/trash?page=1
```

### Favourite and Pin

The favourite and pin endpoints require a Boolean value and the current note version in the JSON request body.

Set a note as favourite:

```json
{
  "favourite": true,
  "version": 1
}
```

Remove a note from favourites:

```json
{
  "favourite": false,
  "version": 1
}
```

Set a note as pinned:

```json
{
  "pinned": true,
  "version": 1
}
```

Unpin a note:

```json
{
  "pinned": false,
  "version": 1
}
```

These endpoints set the provided status rather than automatically toggling it.

### Note Version

Each note has a `version` field that starts at `1`.

The version increases whenever a note is updated, favourited, pinned, moved to trash, or restored.

The update, favourite, pin, and move-to-trash requests must include the current note version in their JSON request body.

For example:

```json
{
  "version": 1
}
```

The API checks the supplied version against the current version in the database before updating the note.

If the versions do not match, the API returns `409 Conflict` with the following message:

`This note has been updated. Please refresh and try again.`

This prevents an older session from overwriting newer note changes.

### Trash Token

When a note is moved to trash, the API returns a `trashToken`.

The token is required when restoring or permanently deleting that note.

For both restore and permanent delete requests, include the token in the JSON request body:

```json
{
  "trashToken": "your_trash_token"
}
```

The token can be obtained from the move-to-trash response or the trash notes list. A stale token cannot be used to restore or permanently delete a different trash entry.

### Notes API Error Responses

Notes endpoints use the following status codes for common errors:

- `400` - Invalid request data.
- `401` - Missing, invalid, or expired authentication token.
- `404` - Note not found in trash.
- `409` - Note version conflict.
- `413` - Request body exceeds the allowed size.
- `503` - Notes database connection pool queue is full.
- `500` - Unexpected server error.

When the notes database queue is full, the API returns:

`Notes service is busy. Please try again shortly.`

## Health Check

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check whether the backend server is responding |

The health check confirms that the server is responding. It does not independently check the database. The database connection is checked when the server starts.

## Authentication

After successful login, the server returns a JWT token.

For protected endpoints, include the token in the request header:

```http
Authorization: Bearer your_token
```

The token is valid for one day. Requests with missing, invalid, or expired tokens are rejected.

## Technologies Used

- Node.js
- Express.js
- TypeScript
- MySQL
- JSON Web Tokens (JWT)
- bcryptjs
- mysql2
- dotenv
- express-rate-limit