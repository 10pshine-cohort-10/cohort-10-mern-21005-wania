# Backend Setup

## Project Overview

Paperly is a notes application backend built with Node.js, Express.js, TypeScript, and MySQL. It provides user authentication and APIs for managing personal notes.

## Technologies Used

- Node.js
- Express.js
- TypeScript
- MySQL
- JSON Web Tokens (JWT)
- bcryptjs
- mysql2
- dotenv
- Pino

## Database Setup

1. Open MySQL Workbench and connect to your MySQL server.
2. Create a new database named `notes_app`.
3. Select `notes_app` from the SCHEMAS panel by double-clicking it.
4. Open `database/schema.sql` from the backend project.
5. Execute the complete SQL script to create the required tables.

The schema creates the following tables:

- `users` - Stores registered user details.
- `notes` - Stores users' notes and related information, including their current version.

## Database Connection

The backend uses two separate MySQL connection pools connected to the same database:

- `database.ts` - Handles authentication and user profile operations.
- `notesDatabase.ts` - Handles notes operations.

Each pool allows up to five active database connections and up to 20 waiting queries.

Notes-related read and write operations share the same pool. A high number of read requests can delay write operations such as updating, restoring, or deleting notes.

If a connection pool's waiting queue is full, the affected request receives a `503 Service Unavailable` response.

## MySQL Public Key Configuration

The backend uses the MySQL RSA public key for authentication with `caching_sha2_password` when SSL/TLS is not enabled.

Each developer must provide their own MySQL public key.

1. Start your MySQL server and open MySQL Workbench.
2. Run the following SQL query:

   ```sql
   SHOW STATUS LIKE 'Caching_sha2_password_rsa_public_key';
   ```

3. Copy the returned public key, including the `BEGIN PUBLIC KEY` and `END PUBLIC KEY` lines.
4. Create a `certs` folder in the backend root directory.
5. Create a file named `public_key.pem` inside it.
6. Paste the copied public key into the file and save it.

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

The backend is configured for local MySQL development using `localhost`. The RSA public key protects the password exchange during authentication but does not encrypt database queries or results.

For remote MySQL connections, configure TLS independently to encrypt database queries and results in transit. The current configuration is intended for local development.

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

JWT_SECRET=your_secret_key
LOG_LEVEL=info
```

Use your own MySQL password and a strong, randomly generated JWT secret.

The `DB_PUBLIC_KEY_PATH` variable specifies the location of your MySQL public key file.

Changing `JWT_SECRET` invalidates existing login tokens, so users will need to log in again.

## Installation

Open the backend folder in your terminal and run:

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

## Logging and Error Handling

The backend uses Pino for logging.

- HTTP request details and response status information are logged using `pino-http`.
- User activities such as signup, login, and note operations are logged.
- Expected client errors are logged as warnings using `logger.warn()`.
- Unexpected server errors are logged using `logger.error()`, including the error name and stack frames.
- Authorization and cookie headers are redacted from HTTP request logs.
- Invalid JSON request bodies return a `400 Bad Request` response.
- Request bodies that exceed the configured size limit return a `413 Payload Too Large` response.
- Other client errors preserve their original 4xx status codes.
- Unexpected server errors return a `500 Internal Server Error` response.

The `LOG_LEVEL` environment variable controls the logging level. Its default value is `info`.

## Build and Start

Compile the TypeScript code:

```bash
npm run build
```

Start the compiled backend:

```bash
npm start
```

Run the build command before starting the compiled version.

## Testing

The backend uses Mocha and Chai for unit testing.

The tests cover:

- Authentication controllers, middleware, and services.
- Note controllers and services.
- Server setup and API error handling.

Run the backend tests:

```bash
npm test
```

Check TypeScript types in the backend source and tests:

```bash
npm run test:types
```

Generate a test coverage report:

```bash
npm run test:coverage
```

## API Endpoints

All API endpoints are prefixed with `/api`.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/signup` | Register a new user |
| POST | `/auth/login` | Log in a user |
| GET | `/auth/me` | Get the authenticated user's details |

Signup and login are public endpoints. The `/auth/me` endpoint requires a valid Bearer token.

### Notes

All notes endpoints require authentication using a Bearer token.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/notes` | Create a note |
| GET | `/notes` | Get active notes |
| GET | `/notes/trash` | Get trashed notes |
| PUT | `/notes/:id` | Update a note |
| PATCH | `/notes/:id/favourite` | Set favourite status |
| PATCH | `/notes/:id/pin` | Set pin status |
| PATCH | `/notes/:id/restore` | Restore a note from trash |
| DELETE | `/notes/:id` | Move a note to trash |
| DELETE | `/notes/:id/permanent` | Permanently delete a note |

### Notes Storage

Users can create and manage multiple notes in their accounts. Notes moved to Trash remain stored until permanently deleted.

### Notes Request Bodies

All note requests require a valid Bearer token.

#### Create a Note

`POST /api/notes`

Required fields:

```json
{
  "title": "My Note",
  "content": "This is my note content.",
  "tag": "Study",
  "color": "blue",
  "paperStyle": "lined"
}
```

The response includes the newly created `noteId`.

#### Update a Note

`PUT /api/notes/:id`

All note fields and the current `version` are required.

```json
{
  "title": "Updated Note",
  "content": "Updated content.",
  "tag": "Study",
  "color": "blue",
  "paperStyle": "lined",
  "version": 1
}
```

The current version is available in the active notes list. A successful update increases the version by one.

#### Update Favourite Status

`PATCH /api/notes/:id/favourite`

```json
{
  "favourite": true,
  "version": 1
}
```

#### Update Pin Status

`PATCH /api/notes/:id/pin`

```json
{
  "pinned": true,
  "version": 1
}
```

Favourite and pin updates also increase the note version.

#### Move a Note to Trash

`DELETE /api/notes/:id`

The current note version is required.

```json
{
  "version": 1
}
```

The response includes a `trashToken` needed to restore or permanently delete the note.

#### Restore a Note

`PATCH /api/notes/:id/restore`

```json
{
  "trashToken": "your-trash-token"
}
```

The trash token is available from the trash list as `trash_token` or from the move-to-trash response as `trashToken`.

#### Permanently Delete a Note

`DELETE /api/notes/:id/permanent`

```json
{
  "trashToken": "your-trash-token"
}
```

Permanently deleting a note removes it from the database.

### Pagination

Both active notes and trash notes support pagination.

- Default page: 1
- Notes per page: 20

Examples:

- `GET /api/notes?page=2` - Get the second page of active notes.
- `GET /api/notes/trash?page=2` - Get the second page of trashed notes.

## Health Check

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check whether the backend is responding |

The health check confirms that the server is responding. It does not independently check the database.

## Important Notes

- Login returns a JWT token that expires after one day.
- Protected endpoints require the token in the `Authorization: Bearer your_token` header.
- Passwords must not exceed 72 bytes.
- Database requests return a `503 Service Unavailable` response when the connection pool queue is full.
- Notes support version checking, favourites, pinning, and trash management.