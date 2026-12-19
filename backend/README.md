# Backend Setup

## Technologies

- Node.js
- Express.js
- TypeScript
- MySQL
- JWT Authentication
- HTTP-only Cookie Authentication

## Database Setup

1. Create a database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your server.
3. Select `notes_app` from the SCHEMAS panel.
4. Open the `database/schema.sql` file.
5. Run the SQL script to create the required tables.

**For an existing database:**

If the `notes` table already exists but does not have the following fields, run `database/migrations/001_add_note_fields.sql` once:

- `tag`
- `color`
- `paper_style`
- `favourite`
- `pinned`
- `deleted`

Do not run the migration if these fields already exist.

The database includes:

- `users`
- `login_attempts`
- `login_attempt_reservations`
- `notes`

Each note is associated with its owner through `user_id`.

## Environment Configuration

1. Create a `.env` file inside the backend folder.
2. Add the required database and JWT settings according to the backend configuration.
3. Do not commit the `.env` file to Git.

## Run Backend

1. Open the backend folder in the terminal.
2. Install the required packages:

   ```bash
   npm install
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

The backend runs at `http://localhost:5000`.

To build the backend:

```bash
npm run build
```

## API Endpoints

Base URL: `http://localhost:5000`

### Authentication

Authentication endpoints are available under:

`/api/auth`

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Log in a user |
| GET | `/api/auth/me` | Get the currently authenticated user |
| PATCH | `/api/auth/change-password` | Change the current user's password |
| POST | `/api/auth/logout` | Log out the current user |

### Cookie Authentication

- After successful login, the server sets a JWT in an HTTP-only cookie.
- Protected routes use the JWT cookie to authenticate requests.
- The frontend sends requests with `credentials: 'include'`.
- The JWT is not stored in localStorage.
- Logging out clears the authentication cookie.

### Notes

All Notes API endpoints require authentication through the HTTP-only JWT cookie.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/notes` | Create a note |
| GET | `/api/notes` | Get all active notes |
| GET | `/api/notes/trash` | Get Trash notes |
| PUT | `/api/notes/:id` | Update a note |
| PATCH | `/api/notes/:id/favourite` | Update favourite status |
| PATCH | `/api/notes/:id/pin` | Update pin status |
| PATCH | `/api/notes/:id/restore` | Restore a note |
| DELETE | `/api/notes/:id` | Move a note to Trash |
| DELETE | `/api/notes/:id/permanent` | Permanently delete a note |

## Note Data

Notes contain the following information:

- Title
- Rich-text content
- Tag
- Color
- Paper style
- Favourite status
- Pin status
- Trash status
- Created and updated timestamps

## User Data Privacy

- Notes are linked to authenticated users.
- Users can only access and manage their own notes.
- Notes routes are protected by authentication middleware.
- Passwords are stored as bcrypt hashes rather than plain text.
- Authentication uses HTTP-only cookies containing JWTs.

## API Testing

Notes API endpoints have been tested using Postman, including create, read, update, delete, favourite, pin, Trash, restore, and user-specific access.

Authentication and Change Password functionality have also been tested.