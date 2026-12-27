# Neon database setup

The Next.js app keeps its Supabase-style query calls, but `from()` and `rpc()` now use the Neon Data API. Supabase Storage remains separate for existing photos and uploads.

## Neon project

- Project: `osis-smk`
- Branch: `production`
- Database: `neondb`
- Data API URL: `https://ep-raspy-sun-brajctdz.apirest.c-6.ap-southeast-1.aws.neon.tech/neondb/rest/v1`
- External JWT verification: `https://osis-smk-pqx4.vercel.app/.well-known/jwks.json`

The role and RLS migration is `migrations/001_data_api_roles_and_policies.sql`. Neon also needs the `anon` and `service_role` Postgres roles attached to its `authenticator` role; these are provisioned on the `osis-smk` branch.

## Environment variables

Required for the database:

- `NEXT_PUBLIC_NEON_DATA_API_URL`
- `NEON_JWT_KID`
- `NEON_JWT_PRIVATE_KEY` (server only)
- `NEON_JWT_PUBLIC_KEY`
- `NEXTAUTH_SECRET`
- `NEXTAUTH_URL`

The `.env.local` file in the project root has a local RSA keypair and local URL values. Keep it out of Git. The matching private/public keys and production URLs are configured in Vercel project `osis-smk-pqx4`.

Supabase Storage variables are still needed for upload and signed image URLs:

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server only)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` is only used for the optional admin users realtime subscription.

The database is on Neon; storage files have not been migrated.
