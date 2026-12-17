# Backend Setup

## Database Setup

1. Create a database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your server.
3. Select `notes_app` from the SCHEMAS panel.
4. Open the `database/schema.sql` file.
5. Run the SQL script to create the required tables.

### Updating an Existing Database

If you already have an existing `notes_app` database, follow these steps to apply the latest database changes:

1. Open MySQL Workbench and select the `notes_app` database.
2. Open `database/migrations/001_add_cleanup_requested.sql`.
3. Run the migration script once to add the reservation cleanup column and index.
4. Open `database/schema.sql` and run it to create any missing tables, including the `notes` table.

**Note:** Do not run the migration again if the column and index already exist. The schema uses `CREATE TABLE IF NOT EXISTS`, so existing tables will not be recreated.

### Rolling Back to an Older Version

The older version does not exclude reservations marked for cleanup. Before switching back to the older version:

1. Stop sending traffic to the newer version.
2. Allow in-flight login requests to finish and give the cleanup worker time to process pending reservations.
3. Check whether any unexpired reservations remain by running:

   ```sql
   SELECT COUNT(*) AS active_reservations
   FROM login_attempt_reservations
   WHERE expires_at > UNIX_TIMESTAMP(NOW(3)) * 1000;
   ```

4. Switch back to the older version only when the count reaches `0`.

This prevents the older version from counting reservations that are still active or have not yet expired.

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