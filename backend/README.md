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
- express-rate-limit

## Database Setup

1. Create a **fresh MySQL database** named `notes_app`.
2. Open MySQL Workbench and connect to your server.
3. Select `notes_app` from the SCHEMAS panel.
4. Open `database/schema.sql`.
5. Run the complete SQL script to create the required tables.

The schema creates the following tables:

- `users` - Stores registered user details.
- `notes` - Stores users' notes and related information, including their current version.

**Important:** Use a fresh database with the updated schema before starting the backend.

## Database Connection

The backend uses two separate MySQL connection pools connected to the same database:

- `database.ts` - Handles authentication and user profile operations.
- `notesDatabase.ts` - Handles notes operations.

Each pool allows one active database connection and up to 20 waiting queries.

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

JWT_SECRET=your_unique_secure_secret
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

### Health Check

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Check whether the backend is responding |

The health check confirms that the server is responding. It does not independently check the database.

## Important Notes

- Login returns a JWT token that expires after one day.
- Protected endpoints require the token in the `Authorization: Bearer your_token` header.
- The login endpoint allows up to 5 failed login attempts per IP address within a 15-minute window.
- Successful login requests are removed from the rate limit count after completion.
- Login rate limits are stored in memory and reset when the backend restarts.
- Passwords must not exceed 72 bytes.
- Notes support pagination with 20 notes per page and a maximum page number of 1000.
- Database requests return a `503 Service Unavailable` response when the connection pool queue is full.
- Notes support version checking, favourites, pinning, and trash management.
- Restoring or permanently deleting a trashed note requires its `trashToken`.
- Note updates use version checking to prevent older sessions from overwriting newer changes.
