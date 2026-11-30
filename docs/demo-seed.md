# Development demo data

Run the idempotent seed after applying the Drizzle migrations:

```powershell
$env:SEED_DEMO_DATA = "true"
npm run db:seed
Remove-Item Env:SEED_DEMO_DATA
```

The script refuses to run unless `NEXT_PUBLIC_SYSTEM=development` and the explicit `SEED_DEMO_DATA=true` switch is set. It upserts fixed `seed-*` IDs and does not delete or truncate existing records.

It populates all 14 tables in `db/schema.ts`, including expired authentication fixtures. Seeded demo account emails use `@whitesmile.test`; the password for those accounts is `WhiteSmileDemo2026!`. Do not enable demo seeding in production.

The X-ray fixture adds metadata only at `seed/demo-panorama.jpg`. Upload a matching image to the private `patient-xrays` bucket if you want that fixture to display an image.
