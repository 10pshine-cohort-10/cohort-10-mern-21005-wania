# Backend Setup

## Database Setup

1. Create a database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your server.
3. Select `notes_app` from the SCHEMAS panel.
4. Open the `database/schema.sql` file.
5. Run the SQL script to create the required tables.

The schema creates the following tables:

- `users` - Stores registered user details.
- `login_attempts` - Tracks failed login attempts.
- `login_attempt_reservations` - Tracks login requests and their status.
- `notes` - Stores users' notes and related information.
- `note_delete_requests` - Stores processed delete request IDs to prevent old requests from deleting restored notes again.

### Updating an Existing Database

If you already have the database created, add the `settled_at` column to the `login_attempt_reservations` table by running:

```sql
ALTER TABLE login_attempt_reservations
ADD COLUMN settled_at BIGINT DEFAULT NULL;
```

Run this statement only once if the column does not already exist.

## Database Connection Pools

The backend uses separate MySQL connection pools for different operations:

- `database.ts` - Handles authentication queries such as signup, login, and user profile requests.
- `loginAttemptDatabase.ts` - Handles failed login tracking and login reservations.
- `notesDatabase.ts` - Handles Notes API database operations.

Separate pools keep authentication, login-attempt tracking, and notes operations independent.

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

JWT_SECRET=your_secret_key
```

Use your own MySQL password and a secure JWT secret.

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

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Log in a user |
| GET | `/api/auth/me` | Get the currently authenticated user's details |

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

### Pagination

The active notes and trash endpoints support pagination.

- Each page returns up to 20 notes.
- The default page is 1.
- Use the `page` query parameter to request another page.

Examples:

```http
GET /api/notes?page=1
GET /api/notes?page=2
GET /api/notes/trash?page=1
```

### Favourite and Pin

The favourite and pin endpoints require a Boolean value in the JSON request body.

Set a note as favourite:

```json
{
  "favourite": true
}
```

Remove a note from favourites:

```json
{
  "favourite": false
}
```

Set a note as pinned:

```json
{
  "pinned": true
}
```

Unpin a note:

```json
{
  "pinned": false
}
```

These endpoints set the provided status rather than automatically toggling it.

### Delete Request ID

When moving a note to trash, include the `X-Delete-Request-ID` header.

```http
X-Delete-Request-ID: your-unique-request-id
```

Use the same request ID when retrying the same delete operation. Generate a new ID for a new delete operation.

Previously processed request IDs are stored in the `note_delete_requests` table. This includes requests received while a note is already in Trash. Recording these requests prevents a delayed retry from moving a restored note back into Trash.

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

## Health Check

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check backend server status |

## Authentication

After successful login, the server returns a JWT token.

For protected endpoints, include the token in the request header:

```http
Authorization: Bearer your_token
```

## Login Attempt Tracking

The application allows five failed login attempts within a 15-minute window for each IP address.

Login requests are tracked using database reservations. Each reservation has a status, an expiry time, and a `settled_at` value.

When a login request finishes, its reservation is marked as settled. This records that the login operation has completed, separately from its expiry time.

If an expired pending reservation is checked during a later login request, it is counted as a failed attempt if it belongs to the current 15-minute window.

**Note:** An interrupted login with the correct password may also count as a failed attempt during recovery.

After the user's credentials are verified, the server returns a JWT. Reservation finalization is handled separately and does not prevent a verified user from receiving a login token.

### Login Reservation Cleanup

The backend runs a scheduled cleanup process for old login reservations.

- Only reservations with a non-null `settled_at` value are eligible for deletion.
- Settled reservations are retained for seven days.
- Deletion is performed in batches to limit database workload.
- Unsettled reservations are not deleted by this cleanup process.

## Technologies Used

- Node.js
- Express.js
- TypeScript
- MySQL
- JSON Web Tokens (JWT)