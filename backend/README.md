# Backend Setup

## Database Setup

### Fresh Database

1. Create a database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your server.
3. Select `notes_app` from the SCHEMAS panel.
4. Open the `database/schema.sql` file.
5. Run the SQL script to create the required tables.

### Existing Database Upgrade

If you already have an existing database, follow these steps before starting the updated backend.

1. Open MySQL Workbench and connect to your server.
2. Select the existing `notes_app` database.
3. Open `database/schema.sql` and run the SQL script.

   This creates any missing tables, including the `notes` table. Existing tables and their data are not replaced. The script does not add missing columns to existing tables.

4. Check whether the `window_start` column already exists:

   ```sql
   DESCRIBE login_attempt_reservations;
   ```

5. If `window_start` does not exist, open `database/migrations/add_window_start.sql` and run the SQL script.
6. If the column already exists, skip the migration.

7. Verify that the required tables and column exist:

   ```sql
   SHOW TABLES;
   DESCRIBE notes;
   DESCRIBE login_attempt_reservations;
   ```

   Confirm that the `notes` table exists and that `login_attempt_reservations` contains the `window_start` column.

**Note:** Do not run the `add_window_start.sql` migration more than once. It is only needed for existing databases that do not already have the column.

## Run Backend

1. Open the backend folder in the terminal.
2. Install the required packages:

   ```bash
   npm install
   ```

3. Create a `.env` file and add your database and JWT settings.

4. Generate a unique JWT secret containing at least 32 bytes. Keep the secret private and use the same secret across all backend instances.

   **For existing deployments:** Check the JWT secret's UTF-8 byte length after trimming whitespace. If it contains fewer than 32 bytes after trimming, generate a new unique secret and update it across all backend instances together. Stop old instances from issuing tokens before switching to the new secret. Users will need to log in again because tokens signed with the old secret will no longer be valid. If the secret passes the 32-byte check, keep its exact original value, including any surrounding whitespace, to preserve existing tokens.

5. Start the backend:

   ```bash
   npm run dev
   ```

The backend runs at `http://localhost:5000`.

## Deployment and Rollback

The login attempt limiter stores shared data in the database. Do not run the old and updated backend versions against the same login limiter tables at the same time.

When deploying an updated version:

1. Stop sending new requests to the old backend.
2. Allow its in-progress login requests to finish.
3. Stop all old backend instances and ensure they can no longer write to the login limiter tables.
4. Apply the required database migrations.
5. Start the updated backend.

When rolling back:

1. Stop sending new requests to the updated backend.
2. Allow its in-progress login requests to finish.
3. Stop all updated backend instances and ensure they can no longer write to the login limiter tables.
4. Start the previous backend version.

Do not allow both versions to modify the login attempt data concurrently.

## API Endpoints

### Health Check

**GET** `/api/health`

Checks whether the backend server is running.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a user |
| POST | `/api/auth/login` | Log in a user |

**Login Request**

POST `/api/auth/login`

Request body:

```json
{
  "email": "user@example.com",
  "password": "your-password"
}
```

After successful login, the API returns an authentication token. Use this token to access the Notes API.

### Notes Management

All Notes API endpoints require a valid authentication token.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/notes` | Get notes of the logged-in user |
| GET | `/api/notes/:id` | Get a specific note |
| POST | `/api/notes` | Create a new note |
| PUT | `/api/notes/:id` | Update an existing note |
| DELETE | `/api/notes/:id` | Delete a note |

### Create Note

**POST** `/api/notes`

The title is required and cannot be empty. The content field is optional.

Request body:

```json
{
  "title": "My first note",
  "content": "This is my first note."
}
```

### Update Note

**PUT** `/api/notes/:id`

Both title and content are required when updating a note.

Request body:

```json
{
  "title": "Updated note",
  "content": "Updated note content."
}
```

## Pagination

The notes list supports pagination through query parameters.

Example:

`GET /api/notes?page=1&limit=20`

- `page`: Page number (default: 1, minimum: 1).
- `limit`: Number of notes per page (default: 20, minimum: 1, maximum: 50).

The response includes a `pagination` object containing:

- `page`: Current page number.
- `limit`: Number of notes requested.
- `hasMore`: Indicates whether more notes are available.

## Storage Limits

- Each note can contain up to 100 KB of content.
- Each user can create up to 1,000 notes.
- Each user can store up to 5 MB of total note content.
- Requests exceeding these limits are rejected.

## Using Authentication in Postman

For Notes API requests:

1. Open the Authorization tab.
2. Select Bearer Token.
3. Enter the token received after login.
4. Send the request.

## API Response Status Codes

| Status Code | Description |
|---|---|
| 200 OK | Request completed successfully |
| 201 Created | Note created successfully |
| 400 Bad Request | Invalid note data, pagination values, or storage limit exceeded |
| 401 Unauthorized | Missing or invalid authentication token |
| 404 Not Found | Note not found |
| 429 Too Many Requests | Too many failed login attempts. Try again later. |
| 500 Internal Server Error | Server error |

## Running Commands

Install dependencies:

```bash
npm install
```

Start development server:

```bash
npm run dev
```

Build the project:

```bash
npm run build
```

Start production server:

```bash
npm start
```
