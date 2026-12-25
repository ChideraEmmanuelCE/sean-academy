# Sean Online School

Sean Online School is a mobile-first learning platform with student enrollment, teacher approval, class scheduling, lessons, assignments, attendance, grading and school operations.

## Backend services

The Vercel Node.js API uses Supabase Auth and PostgREST through a server-only Supabase Secret Key. Browser code never receives that key. Sessions are stored in secure, HttpOnly cookies. Student enrollment is activated only after the server verifies the matching Paystack transaction.

### Required Vercel environment variables

Set these for Production, Preview and Development:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (the legacy `SUPABASE_ANON_KEY` alias is also supported) |
| `SUPABASE_SECRET_KEY` | Supabase server-only secret key; never expose or commit it |
| `PAYSTACK_SECRET_KEY` | Paystack Test Secret Key beginning `sk_test_` |
| `APP_BASE_URL` | Public site origin, e.g. `https://sean-online-school.vercel.app` |

Use Paystack Test Mode while validating this demo. The API intentionally rejects a Paystack live key until the payment flow has been tested and deliberately switched to live mode.

## Database

The Supabase project already contains the core account, student, teacher, subject, lesson, enrollment, payment, assignment, attendance, notification, question and audit tables. The incremental workflow migration is versioned at:

`supabase/migrations/20261225_school_learning_workflows.sql`

It adds class enrollment, class assignments, submissions, grades, lesson progress, teacher replies, per-subject capacity and idempotency fields. Row Level Security is enabled on the new tables. Server API requests use the Supabase Secret Key; the key must remain server-side.

## Implemented API routes

- Authentication: `/api/auth/login`, `/api/auth/session`, `/api/auth/logout`, `/api/auth/profile`
- Student: `/api/student/data`, `/api/student/actions`
- Teacher: `/api/teacher/register`, `/api/teacher/data`, `/api/teacher/actions`
- School operations: `/api/operations/data`, `/api/operations/actions`
- Payments: `/api/paystack/initialize`, `/api/paystack/verify`
- Health: `/api/health`

The one-time student enrollment fee is ₦5,000. The verification endpoint checks the Paystack transaction status, exact amount, NGN currency, payer email, enrollment reference and stored payment record before enabling the student account.

## School operations account

Create a trusted staff account in Supabase Authentication, then set its profile role in the SQL Editor:

```sql
update public.profiles
set role = 'operations', is_active = true
where email = 'YOUR_TRUSTED_STAFF_EMAIL';
```

Only grant this role to authorized school staff.

## Local checks

Use Node.js 22 or newer:

```sh
npm run build
npm test
```

The build checks required route files, JavaScript syntax and accidental exposure of server-only credentials in the browser bundle. Tests cover core enrollment rules and session helpers. These automated checks do not replace a real end-to-end test with a Paystack test transaction and a test student/teacher account.

## Deployment

Vercel deploys the root frontend and the `api/` serverless functions. After changing environment variables, redeploy the project. The health endpoint checks Supabase connectivity and the presence of a Paystack test key:

`https://sean-online-school.vercel.app/api/health`

A successful deployment or health check alone does not prove every classroom workflow has passed end-to-end testing. Validate student registration/payment, login, teacher approval, class publication, lesson access, assignment submission and grading before using real payments.
