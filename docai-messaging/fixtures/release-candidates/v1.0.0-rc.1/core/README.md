# DocAI Messaging Core v1.0.0 fixtures

This corpus fixes the Compatibility Core projection inputs and generated document sets for DocAI Messaging v1.0.0. Files under `source/focused/` are independent edge-case inputs and do not contribute to the contract-complete main projection.

## Projection-input manifest

`source/projection-input-manifest.json` is the complete profile-independent snapshot used to derive the main projection identity. Its `sources` array contains only `storefront.asyncapi.json` and `storefront-behavior.json`; each `sha256` value covers the exact bytes of the named file. The manifest also fixes the source-application perspective, fact-domain precedence, empty counterpart-mapping and stable-name-override sets, exact adapter rule versions, generator version, and publication-policy identity. Array order is significant where stated below and is therefore part of the projection identity.

Serialize the manifest canonically as follows:

1. Encode one JSON object as UTF-8 without a byte-order mark.
2. Use only the fixed ASCII member names shown by the manifest schema and recursively order every object's member names by ascending UTF-8 byte order.
3. Emit `adapters` in ascending `(class, target, ruleVersion)` order, `precedence` in ascending `factDomain` order, and `sources` in ascending `sourceId` order. A precedence entry's `sourceOrder` remains semantic priority order from highest to lowest and must not be re-sorted.
4. Preserve all other array order, including an empty array, exactly as configured.
5. Use compact JSON with no insignificant whitespace, then append exactly one LF byte. Do not emit CR, trailing whitespace, or additional lines.

The SHA-256 digest of those exact manifest bytes becomes `projection_digest`; `projection_id` is derived from that digest by the normal DocAI Messaging identity rule. Generation time, run identity, output profile, and focused-source inputs are intentionally absent because they do not belong to this profile-independent projection snapshot.

## Contract-complete full set

`valid/full/` contains the main contract-complete document set for the `storefront-service` perspective. It projects both selected source operations into `INDEX.md` and `channels/orders.md`, including one RECEIVE event, one SEND command, the command's explicit reply, and operation failure handling. `CONVENTIONS.md` records all Compatibility Core convention headings; the authoritative no-rate-limit state uses `none`. The main set contains no `unknown` or `unsupported` marker.

The document set is a closed root. Source inputs and evidence remain outside `valid/full/` and therefore do not participate in its `set_digest`. Use the projection manifest explicitly when checking or refreshing identity:

```sh
node docai-messaging/tools/restamp-document-set.mjs --projection-manifest docai-messaging/fixtures/release-candidates/v1.0.0-rc.1/core/source/projection-input-manifest.json docai-messaging/fixtures/release-candidates/v1.0.0-rc.1/core/valid/full
```

The command is a non-mutating dry-run unless `--write` is supplied. A current set reports `restamp required: no`.

## Source traceability

`SOURCE-TRACEABILITY.md` maps opening metadata, INDEX rows, every CONVENTIONS section, operation units, message and payload representations, known-absence states, and the absence of incomplete markers to exact source locations or projection-manifest decisions. It also records the checker boundary: source fixtures are versioned evidence, not a public AsyncAPI-to-DocAI converter interface.

## Read-only Core checker

From the repository root, validate the earlier 0.17.1 default corpus with:

```sh
node docai-messaging/tools/check-core-fixtures.mjs
```

Pass the RC Core directory explicitly to validate the 1.0.0 corpus:

```sh
node docai-messaging/tools/check-core-fixtures.mjs docai-messaging/fixtures/release-candidates/v1.0.0-rc.1/core
```

The checker runs every manifest case, audits one primary concern for every invalid case, requires every Core rule to be cited by a manifest expectation or coverage-matrix row, and requires a contiguous matrix whose rows are all `covered`. It never restamps or otherwise modifies the corpus. Identity refresh remains an explicit `restamp-document-set.mjs` operation.

`PUBLICATION.json` binds this Core fixture to the release publication scope, projection manifest and adapter mappings. The [RC review](../REVIEW.md) records the source and semantic checks for both Core and Complete. Use the [conformance checker](../../../../tools/check-conformance-fixtures.mjs) for the combined release corpus.
