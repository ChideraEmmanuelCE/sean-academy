# Sean Online School

A responsive education platform with payment-verified student enrollment, teacher approval, automatic subject-based teacher assignment, and shared student/teacher learning workflows.

## Student enrollment and payment

Student enrollment costs **₦5,000 once**. The browser sends the registration to serverless endpoints, then redirects to Paystack's hosted checkout. The server verifies the Paystack transaction reference, successful status, exact amount (`500000` kobo), NGN currency, and payer email before activating enrollment. A redirect or browser message alone never grants lesson access.

Student identity, enrollment, subject selections, and editable profiles are stored in Supabase. After payment verification, each selected subject is matched to an approved teacher with available subject and total capacity; if none is available, the assignment remains pending and is retried when teacher approval or availability changes. Students see only published classes, lessons, and assignments attached to their enrolled classes. Quiz answers are checked by the server, assignment submissions and grades are stored centrally, and questions and notifications are shared with the assigned teacher.

Teacher registration starts in a pending-approval state. Approved teachers can manage classes, publish lessons and assignments, reply to student questions, grade submissions, and record attendance. Lesson video links must be YouTube URLs; lesson cards show YouTube thumbnails, and students can watch the videos embedded in a lesson or open them directly on YouTube. Attendance and lesson notes can be queued locally while offline; queued entries remain on the device until the server confirms the idempotent sync operation. Role-protected Vercel endpoints derive student, teacher, and operator identities from the authenticated session. The service worker bypasses API caching.

## Configure test mode

The frontend is served as static files and the existing `api/` routes run as Vercel Node.js functions. A static-only server can preview the UI but cannot run authentication, enrollment, or payment endpoints.

### Configure external services

1. Create a Supabase project. For manual setup, run [`supabase/schema.sql`](./supabase/schema.sql) in **Supabase Dashboard → SQL Editor**. If using `deploy.ps1`, leave the project schema empty; the script applies this schema as a migration. The app enables RLS and revokes direct `anon`/`authenticated` table access; database operations go through the server using the service-role key.
2. In **Supabase Dashboard → Project Settings → API**, copy the Project URL and anon/public key. Under **API Keys → Legacy API keys**, copy the `service_role` key. The server currently expects that JWT-style service-role key. Never put it in frontend code.
3. In **Paystack Dashboard → Settings → API Keys & Webhooks**, switch to **Test Mode** and copy the **Test Secret Key** (starts with `sk_test_`). Do not use a live key; the enrollment backend rejects it.
4. In **Vercel Dashboard → Project → Settings → Environment Variables**, set the following for the environments you will deploy:

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | Supabase Project URL |
   | `SUPABASE_ANON_KEY` | Supabase anon/public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase legacy `service_role` key (server-side only) |
   | `PAYSTACK_SECRET_KEY` | Paystack **test** secret key (`sk_test_…`) |
   | `APP_BASE_URL` | Production site origin, e.g. `https://your-project.vercel.app` (no path). Vercel previews use the platform-provided `VERCEL_URL` fallback. |

5. In Paystack **Test Mode → Settings → API Keys & Webhooks**, add `https://YOUR_DOMAIN/api/paystack/webhook` as the webhook URL. Webhook signatures are verified against the raw request body, and the server independently verifies every transaction before activating enrollment.

### Build, test, and run

Use Node.js 22 or newer. This project has no third-party npm runtime dependencies.

```sh
npm install
npm run build
npm test
npx vercel dev
```

`npm run build` checks JavaScript syntax, local imports, required API routes, browser-secret exposure, and that every schema table is covered by RLS. `npm test` exercises Paystack amount, currency, email, enrollment metadata, transaction ID, and test-key checks. These automated tests do not replace a live Supabase/Paystack test transaction.

For local development, link the project with Vercel and pull development variables to `.env.local` with `npx vercel env pull .env.local`; `.env.local` is ignored by git. `.env.example` contains placeholders only. Do not commit `.env` files, service-role keys, or Paystack secrets.

### Deploy

Import the repository in Vercel with the project root as the Root Directory. [`vercel.json`](./vercel.json) runs the build check, publishes the existing root frontend, and configures the API functions. Add the environment variables above, deploy, then set `APP_BASE_URL` to the assigned HTTPS Vercel origin and redeploy. Apply the schema before testing registration. Configure the Paystack webhook after the public domain is available.

On Windows, [`deploy.ps1`](./deploy.ps1) automates a first deployment from PowerShell. From the project root, run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy.ps1
```

The script installs missing Node.js, Git, and GitHub CLI tools with `winget` (and requires Node.js 22+), runs the build and tests, creates a Supabase migration from `schema.sql`, asks for confirmation before applying it to a new/empty Supabase project, pushes a private-by-default GitHub repository, sets Vercel environment variables from hidden terminal input, deploys twice to set the final origin, and prints the live URL. It prompts for GitHub/Vercel sign-in and a Supabase access token; those authentication flows may open a browser. Supabase CLI may also request the database password in the terminal. It prints the Paystack webhook URL for adding in Paystack Test Mode. CLI deployment does not connect GitHub push events to Vercel; configure that integration in Vercel if automatic redeploys on future pushes are needed.

## Create the first school operator

Teacher registrations require approval through the Operations portal. Create a trusted operator account in Supabase Authentication, then run a SQL statement in the Supabase SQL editor for that account. Replace the placeholder UUID with the account's actual Auth user ID:

```sql
update auth.users
set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
  || '{"role":"operator","full_name":"School Operations"}'::jsonb
where id = 'REPLACE_WITH_AUTH_USER_UUID';

insert into public.operational_users (user_id)
values ('REPLACE_WITH_AUTH_USER_UUID')
on conflict (user_id) do nothing;
```

Only add trusted school staff to `operational_users`. The Operations portal can approve or suspend teachers and reassign students; assignment changes are capacity-checked server-side and recorded in the assignment history. Approving a teacher automatically retries eligible pending student assignments.

## Deployment and validation notes

For manual deployment, apply the current [`supabase/schema.sql`](./supabase/schema.sql) before deploying the matching API code; `deploy.ps1` applies it through a Supabase migration instead. The schema includes the connected learning tables, protected RPCs, automatic assignment and class enrollment triggers, and RLS enabled with no client table policies (default deny). Schema changes have not been executed against a live Supabase/PostgreSQL instance in this workspace; use a test project first and inspect the result before production use.

