# Media Library V1.0: review candidate

Scope: [#49](https://github.com/kswlawclub/ksw-web/issues/49), after [approved design C](https://github.com/kswlawclub/ksw-web/issues/47). Admin entry stays at `/admin/gallery`. No public page consumes draft slots.

## Ownership and compatibility

| Source observed in code | Handling in V1 |
| --- | --- |
| Public `src/app/gallery/page.tsx`: active `gallery_items`, ordered by sort order/creation, plus bundled `public/images/gallery/` | Same query, route, public fields, ordering and fallbacks. No bulk promotion or URL rewrite. |
| Former Admin Gallery: `gallery-images/full/` and `thumb/` paired WebPs | Reuse existing gallery UUID, title/alt text, category, featured/order and upload processor. New object versions use fresh random names. |
| Home hero club logo, bundled Life at KSW images and highlights | Keep existing sources. Four nullable draft slots: `home.hero`, `life.feature`, `life.sideline`, `life.community`; never publish automatically. |
| Competition covers (`leagues.cover_image_url`, same bucket, `competitions/covers/`); team/sponsor logos; member portraits and staged staff paths | Separate ownership. No adopt, move, removal, presigned read or scanning. Unchanged Admin and public consumers. |
| Finance receipts, private records, member identity/documents | Never candidates. Upload is for explicitly approved **public website images**. Hiding a Gallery row is not access revocation for a public URL. |

This is a code inventory, not an inventory of real photographs. The KSW read-only metadata check covered the Gallery schema, not any member data, rows or object contents.

## Why a migration

URL-only placement cannot guard against an archived asset or a concurrent change. One migration adds state/version to existing Gallery rows, four service-only draft pointers and an atomic selection operation. Existing rows default to legacy, retaining their UUID, publication and URLs. Approve one known owned full/thumb pair at a time after checking permission and both objects, or supply replacement public artwork. Never infer consent from a public URL. Hidden approved media may be selected; archived/legacy media may not. Sharing and clearing slots never copy files. Gallery SELECT stays published-only; public roles cannot manage assets or see drafts. No Storage policy changes.

## Review and release gate

1. Evidence: isolated PostgreSQL 17 + PostgREST, actual Next Admin and public Gallery, signed synthetic Admin session, real Sharp conversion, disposable in-memory Storage HTTP fixture. No hosted Storage integration or physical-device test is claimed. Mobile screenshots use synthetic artwork.
2. Before a separately approved release: verify KSW target, candidate SHA/digest, versions, existing table/policies/grants, UUID identity, legacy public projection, service permissions and bucket configuration. Ensure there is a privately verified recovery point; record existing ACLs/policies, row IDs/publication and both object keys for the limited affected scope. Do not expose URLs/content/private inventory in GitHub.
3. Pause Gallery administration including old deployments. Apply migration once via normal ledger, release reviewed application, then verify Admin access and signed-out Gallery projection. No automatic object import, Home activation or public upload smoke. Without the migration the new workspace fails closed; hosted Preview does not connect to the library.
4. On failure freeze Gallery writes. Leave additive schema and protections in place; public Gallery is backwards-compatible. Do not re-enable the legacy delete action. Restore reviewed app version with Gallery management disabled if needed. Retain draft references and valid object versions. For a specific replacement restore the recorded previous URL pair against the same UUID under controlled review; reconcile row and slot versions. Do not delete files on ambiguous metadata commits: a private reconciliation must establish no users/references before any later authorized cleanup. Structural rollback requires a separate recovery review, including post-release writes, ledger and prior ACLs; never blindly drop or restore over newer data.

## Reproduce locally

Run `node --test scripts/media-library/boundaries.test.mjs`. For the full browser/DB run use an isolated temporary copy named `/private/tmp/ksw-media49.<random>` with source, public assets, package/build config and dependencies, **without any env files**. Build there with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49529`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-public`, `SUPABASE_SERVICE_ROLE_KEY=fixture-service`. Provide Playwright Core under the copy's `qa/node_modules` and local Chrome; no repo package changes. From the checkout run `KSW_MEDIA_FIXTURE_DIR=<copy> node scripts/media-library/acceptance.mjs`. Requires local ports 49529/49530 and cached Docker images specified in compose. The script applies SQL only inside its newly named fixture database, removes its containers/volume/network, closes Chrome and writes synthetic screenshots under the disposable copy.
