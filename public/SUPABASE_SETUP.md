# Connect the billing app to Supabase

This setup guide is published with the app so the setup link works on Vercel.

1. Create a Supabase project.
2. In your Supabase project, open **SQL Editor** and run the full schema from the [GitHub repository](https://github.com/baidantikd-maker/MAA_SARADA_BILLING/blob/main/supabase/schema.sql).
3. In Vercel, open the project settings and add these Environment Variables for the Production environment:

   ```text
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-public-publishable-key
   ```

4. Redeploy the Vercel project after saving the variables.

Use only a publishable key in this browser app. Never add a Supabase secret or service-role key to a `VITE_` variable.

## Access and data

This no-sign-in version uses the public Supabase `anon` role. Anyone who can reach the deployed app and project can read and change the shared billing workspace. Keep one active browser at a time because simultaneous changes are not merged.
