# Project TODO / Handoff

Last updated: 2026-12-23

## Start here

- Production site: https://gadgethubbd.vercel.app/
- Repository: `RajibDX/gadgethub-bd`, branch `main`
- Latest application commit: `109afd0` (`feat: restore original hero product carousel`)
- The live hero uses the original three-card carousel: one card each for Earbuds, Fast Chargers, and Screen Protectors. Each card rotates randomly through that category's top three products every five seconds and shows the product image, category, name, and price.
- Product ranking uses units on confirmed, shipped, and delivered orders. If no sales data is available, products remain in newest-first catalog order.
- The latest Vercel deployment succeeded. No Supabase schema or product records were changed by the hero work.

## Completed

- [x] Set the package version to `2.0.0`.
- [x] Add sales-ranked hero product candidates, with a newest-first fallback.
- [x] Restore the original compact carousel after trying a static nine-card design.
- [x] Verify the production build, typecheck, lint, and live carousel.
- [x] Connect the Vercel project to this GitHub repository and deploy from `main`.

## Next steps

- [ ] Review the Supabase category for `Spigen Glas.tR EZ Fit HD Screen Protector`; it is currently labeled `earbuds`, so it appears in the Earbuds hero group. Confirm before changing product data.
- [ ] Check that other products are assigned to the intended hero categories.
- [ ] After any approved data correction, verify the live product grouping and check the carousel at mobile widths.

## Working-tree note

There are unrelated local changes that were intentionally left untouched. Do not stage or revert them as part of hero work without checking with the user:

- `src/lib/payment-config.ts`
- `tsconfig.json`
- `.vscode/`
- `src/lib/supabase/server-only-marker.ts`
