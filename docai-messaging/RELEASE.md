# DocAI Messaging v1.0.0 release

The [stable corpus](fixtures/conformance/v1.0.0/) is a byte-for-byte copy of the [reviewed RC](fixtures/release-candidates/v1.0.0-rc.1/). Both contain 1,607 files including the inventory. The inventory retains the RC label as provenance. The specification declares the publication status.

## Freeze and verification

Run from the repository root. Before approval, use the pre-freeze check with the Draft specification and RC label. After approval, update the specification's publication wording to status `Stable` and label `v1.0.0 | complete surface`, then run the release check.

```sh
node docai-messaging/tools/check-release-readiness.mjs --pre-freeze
node --test docai-messaging/tools/tests/*.test.mjs
node docai-messaging/tools/check-conformance-fixtures.mjs docai-messaging/fixtures/conformance/v1.0.0
node docai-messaging/tools/check-release-readiness.mjs
git diff --check
```

The readiness check compares every file with the reviewed snapshot, recomputes the full and compact set digests from document-relative paths, and checks projection identities against the manifest. It runs all 264 Core, 938 Complete and 44 compatibility cases. The [coverage matrix](fixtures/conformance/v1.0.0/COVERAGE.md) and [source mapping](fixtures/conformance/v1.0.0/SOURCE-TRACEABILITY.md) record the evidence. The [review](fixtures/conformance/v1.0.0/REVIEW.md) records zero open blockers, wording issues and questions.

The conformance replay verifies recorded token arithmetic and input bytes. For exact counts, install the [pinned requirements](tools/token-evidence-requirements.txt) and run the separate recount.

```sh
python3 docai-messaging/tools/build-token-evidence.py --integrate --check docai-messaging/fixtures/conformance/v1.0.0/evaluations/tasks.json
```

## Proposed specification wording

After freeze approval, replace the two declaration lines in [README.md](README.md) with these exact lines, retaining the blank line between them.

```markdown
> Specification version: 1.0.0 | status: Stable

> Publication label: v1.0.0 | complete surface
```

Replace the paragraph beginning “The [release candidate]” with the following text. The release checker compares the resulting specification with the expected SHA-256 digest.

```markdown
The [v1.0.0 conformance corpus](fixtures/conformance/v1.0.0/) preserves the reviewed [release candidate](fixtures/release-candidates/v1.0.0-rc.1/) byte for byte. Its documents declare `1.0.0`. Its publication scope is `docai-messaging-conformance` version `1.0.0`. The earlier [Compatibility Core corpus](fixtures/core/v0.17.1/) and [complete candidate](fixtures/complete-candidates/v0.17.1/) retain their 0.17.1 contract. DocAI Messaging is versioned independently from DocAI HTTP, but deliberately reuses its compatibility model, marker vocabulary, and table grammar so that a reader or tool that knows one format can learn the other cheaply.
```

## Specification review

The [rule catalog](fixtures/conformance/v1.0.0/rules.json) ties machine checks to the specification. The remaining judgments use the reviewed source facts, the concrete examples and the reader's deployment context.

| Sections | Executable evidence | Review judgment |
|---|---|---|
| §2 | Message, operation, trust and routing rules in §§3–5 | Check that selected context is sufficient for each task and that examples and operation groupings are realistic. |
| §§3–3.7 | Metadata, identity, routing, conventions, profiles, syntax, adapters and trust rules. The reader corpus covers §3.1. | Check source authority, publication scope, adapter semantics, disclosed limitations and reader-specific readiness. |
| §§4–4.1 and §5 | Operation, Message, Reply, failure, reference and Workflow rules | Compare behavior and workflow meaning with authoritative inputs, including known absence and recovery obligations. |
| §§6–6.2 | Language, table, trust, routing and total-input accounting rules | Check prose fidelity, distribution safety, retrieval assumptions, target runtime and measured regressions. |
| §7 | Source, perspective, schema and adapter rules | Check the selected AsyncAPI semantics, pass-through facts and omissions against the source matrices. |
| §8 | Core, Complete and compatibility inventories and the conformance checker | Check the publication claim against the reviewed scope and the separate release decision. |

The Core matrix covers seven authority domains. The Complete matrix also covers synthetic context, convention dependencies, operation summaries and tasks, storefront context selection and workflow labels. Its thirteen domains correspond to the precedence entries in the [projection manifest](fixtures/conformance/v1.0.0/source/projection-input-manifest.json).

## Publication

The maintainer approves the freeze, reviews the release commit, and handles tagging, pushing and publication. The component tag is `docai-messaging/v1.0.0`. Preserve the reviewed corpus bytes. A change to normative meaning, checker behavior or fixture expectations requires a new candidate and review under §3.1. For this initial release, use `v1.0.0-rc.2` if another review cycle is needed.
