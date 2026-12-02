# Supabase setup

The app stores one private JSONB billing record per signed-in user in Supabase. Row Level Security policies in `supabase/schema.sql` restrict each account to its own record.

## Connect the app

1. Create a Supabase project.
2. In the Supabase SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql).
3. In the project settings, copy the Project URL and the public publishable key (the legacy anon key is also accepted). Never put a `service_role` or secret key in this browser app.
4. Copy `.env.example` to `.env.local` and replace the two values:

   ```text
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-public-key
   ```

5. Restart the development server with `npm run dev`.
6. In Supabase Auth URL Configuration, add `http://localhost:5173` to the allowed redirect URLs for local email confirmation. Add your deployed app URL when you deploy it.
7. Create an account with the app's sign-up form. If email confirmation is enabled in Supabase Auth, confirm the email before signing in.

## Import data already in this browser

When a new Supabase account has no cloud billing record but this browser has saved billing data, the app asks whether to import it or start with an empty workspace. The choice only copies data to the signed-in account; it does not delete the browser copy.

Each signed-in account has an isolated billing record. The app loads the cloud record at sign-in and saves changes back to it; simultaneous edits from multiple browsers are not merged, so use one active browser at a time. Multi-user roles and shared workspaces are not part of this setup.
