# Backend Setup

## Database Setup

1. Create a database named `notes_app` in MySQL.
2. Open MySQL Workbench and connect to your server.
3. Select `notes_app` from the SCHEMAS panel.
4. Open the `database/schema.sql` file.
5. Run the SQL script to create the required tables.

### Updating an Existing Database

If you already have an existing `notes_app` database, follow these steps to apply the latest database changes:

1. **Stop all running instances of the older backend version before starting the upgrade.**
2. Ensure that no older-version instance can receive login requests.
3. Do not run the older and newer backend versions together during the upgrade. Mixed-version operation is not supported because the older version may delete reservations created by the newer version before they expire.
4. Open MySQL Workbench and select the `notes_app` database.
5. Open `database/migrations/001_add_cleanup_requested.sql`.
6. Run the migration script once to add the reservation cleanup column and index.
7. Open `database/migrations/002_add_reservation_time_source.sql`.
8. Run the migration script once to add the reservation time-source column.
9. Open `database/schema.sql` and run it to create any missing tables, including the `notes` table.

**Note:** Do not run a migration again if its column and index already exist. The schema uses `CREATE TABLE IF NOT EXISTS`, so existing tables will not be recreated.

### Rolling Back to an Older Version

Before switching back to the older version:

1. Stop sending new traffic to the newer version.
2. Allow all in-flight login requests to finish.
3. Stop the newer backend instances and their cleanup workers.
4. Check whether any reservations remain:

   ```sql
   SELECT COUNT(*) AS remaining_reservations
   FROM login_attempt_reservations;
   ```

5. If the count is greater than `0`, first confirm that all backend instances have stopped and no login requests are still running. Then clear the remaining reservations:

   ```sql
   DELETE FROM login_attempt_reservations;
   ```

6. Verify that the table is empty:

   ```sql
   SELECT COUNT(*) AS remaining_reservations
   FROM login_attempt_reservations;
   ```

7. Switch back to the older version only when the count reaches `0`.

The manual cleanup does not depend on the newer cleanup worker. Only clear reservations after all login traffic has stopped and all in-flight requests have finished.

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