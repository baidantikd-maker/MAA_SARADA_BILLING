# Supabase setup

The app opens directly without a sign-in screen. It saves its workspace to `billing_workspace`; a database trigger mirrors the content into normalized `billing_companies`, `bill_records`, and `bill_entries` tables. The `bill_reports` view calculates invoice-level freight, fuel, GST, rounding, and grand totals from those tables. The SQL also seeds the fixed issuer details in `billing_profile`.

## Connect the app

1. Create a Supabase project.
2. In the Supabase SQL Editor, run the full, updated [`supabase/schema.sql`](supabase/schema.sql). It creates the tables, report view, and sync trigger, and backfills the normalized tables from an existing workspace row.
3. In the project settings, copy the Project URL and the public publishable key (the legacy anon key is also accepted). Never put a `service_role` or secret key in this browser app.
4. Copy `.env.example` to `.env.local` and replace the two values:

   ```text
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-public-key
   ```

5. Restart the development server with `npm run dev`.

When updating an existing deployment for cash billing, rerun the updated `supabase/schema.sql` in the SQL Editor so the workspace sync trigger separates cash bill records and includes saved walk-in customers in reports.

## Existing billing data

The SQL copies the previous cloud record automatically when the old `billing_data` table has exactly one row. If it does not, the app uses this browser's saved `cbill` data to initialize the shared workspace. Keep a JSON backup from **Settings & backup** before switching the database setup.

## Access model

The SQL grants the public Supabase `anon` API role read and write access to the shared billing row. This means anyone who can reach the app and its public Supabase project can view, add, edit, or delete its billing data. Use this setup only if that public shared access is acceptable for your deployment. The normalized base tables are maintained by the trigger; `bill_reports` is selectable through the Data API. Never put a Supabase service-role or secret key in the browser app.

The app stores all browser users' changes in the same shared row. Simultaneous edits from multiple browsers are not merged, so use one active browser at a time. If the previous per-user table has exactly one row, the SQL copies it to the shared workspace. Otherwise, if this browser has old local billing data, the app seeds the shared row from that data when the row is first created.
