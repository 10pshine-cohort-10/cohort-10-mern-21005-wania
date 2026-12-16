# Backend Setup

## Database Setup

1. Create a database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your server.
3. Select `notes_app` from the SCHEMAS panel.
4. Open the `database/schema.sql` file.
5. Run the SQL script to create the required tables.

## Environment Configuration

1. Create a `.env` file in the backend folder.
2. Copy the settings from `.env.example`.
3. Update the database credentials according to your MySQL configuration.
4. Generate a strong random JWT secret and replace the placeholder.

To generate a secure JWT secret, run this command:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Copy the generated value into your `.env` file:

```env
JWT_SECRET=your_generated_secret
```

Do not use the example placeholder as your actual JWT secret. Keep your `.env` file private and never commit it to GitHub.

## Run Backend

1. Open the backend folder in the terminal.
2. Install the required packages:

   ```bash
   npm install
   ```

3. Make sure your `.env` file is configured.
4. Start the backend:

   ```bash
   npm run dev
   ```

The backend runs at `http://localhost:5000`.
