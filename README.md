<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/a5cd0134-15b8-49a0-94a2-69dc895941ed

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Supabase visitor-photo storage

The user gallery uses generated demo placeholders and does not require the local
images in `public/assets/aistudio` or `src/assets/images`; those folders are
excluded from Git and production builds. Camera photos are uploaded only after a
visitor accepts the on-screen consent notice. The admin gallery uses Supabase
Auth and signed URLs for the private `visitor-captures` bucket.

1. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_PUBLISHABLE_KEY`. Restart the dev server after changing them.
2. In the Supabase SQL Editor, run `supabase/setup.sql` once.
3. Create the admin user in **Authentication → Users**.
4. In the SQL Editor, add that user's UUID to `public.app_admins`, for example:
   `insert into public.app_admins (user_id) select id from auth.users where email = 'admin@example.com' on conflict do nothing;`
   The client and Storage policies use this table to restrict admin access.
5. Disable public email sign-ups if only the admin should sign in.
6. Add the same `VITE_` variables to the hosting provider's build environment.

The publishable key is intended for browser use; never use a `service_role` or
secret key in the frontend. The SQL permits anonymous uploads to this private
bucket so visitors can submit a consented photo. The consent UI is not a
server-side abuse control: add CAPTCHA/rate limiting or a trusted upload API
before opening this upload endpoint to the public.
