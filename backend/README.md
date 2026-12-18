# Backend Setup

## Database Setup

1. Create a database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your server.
3. Select `notes_app` from the SCHEMAS panel.
4. Open the `database/schema.sql` file.
5. Run the SQL script to create the required tables.

## Run Backend

1. Open the backend folder in the terminal.
2. Install the required packages:

   ```bash
   npm install
   ```

3. Create a `.env` file and add your database and JWT settings.
4. Start the backend:

   ```bash
   npm run dev
   ```

The backend runs at `http://localhost:5000`.

## API Endpoints

### Health Check

**GET** `/api/health`

Checks whether the backend server is running.

### Authentication

**Login**

- Method: POST
- Endpoint: `/api/auth/login`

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
| GET | `/api/notes` | Get all notes of the logged-in user |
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

### Using Authentication in Postman

For Notes API requests:

1. Open the Authorization tab.
2. Select Bearer Token.
3. Enter the token received after login.
4. Send the request.

### API Response Status Codes

| Status Code | Description |
|---|---|
| 200 OK | Request completed successfully |
| 201 Created | Note created successfully |
| 400 Bad Request | Invalid note ID or note data |
| 401 Unauthorized | Missing or invalid authentication token |
| 404 Not Found | Note not found |
| 500 Internal Server Error | Server error |
