# Backend Setup

## Database Setup

1. Create a database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your server.
3. Select `notes_app` from the SCHEMAS panel.
4. Open the `database/schema.sql` file.
5. Run the SQL script to create the required tables.

The schema creates the following tables:

- `users` – Stores registered user details.
- `login_attempts` – Tracks failed login attempts.
- `login_attempt_reservations` – Manages temporary login attempt reservations.
- `notes` – Stores users' notes and their related information.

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
| GET | `/api/notes` | Get all active notes |
| GET | `/api/notes/trash` | Get trashed notes |
| PUT | `/api/notes/:id` | Update a note |
| PATCH | `/api/notes/:id/favourite` | Toggle note favourite status |
| PATCH | `/api/notes/:id/pin` | Toggle note pin status |
| PATCH | `/api/notes/:id/restore` | Restore a note from trash |
| DELETE | `/api/notes/:id` | Move a note to trash |
| DELETE | `/api/notes/:id/permanent` | Permanently delete a note |

### Health Check

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check backend server status |

## Authentication

After successful login, the server returns a JWT token.

For protected endpoints, include the token in the request header:

```http
Authorization: Bearer your_token
```

## Technologies Used

- Node.js
- Express.js
- TypeScript
- MySQL
- JSON Web Tokens (JWT)
