#!/usr/bin/env python3
"""Build the initial complete-candidate total task input token evidence."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import subprocess
import sys
import shutil
import tempfile
from copy import deepcopy
from typing import Any

sys.dont_write_bytecode = True
from lib.token_evidence_accounting import (
    EvidenceError, canonical_json, frame, nearest_rank, sha256_bytes, token_count, tokenizer_for,
)

TOOL_DIR = Path(__file__).resolve().parent
RUNS = ("full", "compact", "baseline")
TOKENIZER = {"library": "tiktoken", "version": "0.13.0", "encoding": "o200k_base"}
COMPONENTS = {
    "sharedContextTokens": "shared-task-context",
    "formatSpecificInstructionTokens": "format-specific-instructions",
    "toolResultContextTokens": "retrieval-tool-result-context",
    "documentTokens": "loaded-document-context",
}


def require(condition: bool, message: str) -> None:
    if not condition:
        raise EvidenceError(message)


def read_json(path: Path) -> tuple[bytes, dict[str, Any]]:
    raw = path.read_bytes()

    def unique_object(items):
        result = {}
        for key, value in items:
            require(key not in result, f"duplicate JSON key: {key}")
            result[key] = value
        return result

    value = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_object)
    require(isinstance(value, dict), f"{path.name} must be a JSON object")
    return raw, value


def nonempty(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def validate_reader_accounting(readers: Any) -> None:
    require(isinstance(readers, dict) and set(readers) == set(RUNS), "reader accounting requires every representation")
    modes = set()
    for name, reader in readers.items():
        require(isinstance(reader, dict) and reader.get("mode") in ("included", "preinstalled"),
                f"invalid reader accounting for {name}")
        mode = reader["mode"]
        modes.add(mode)
        if mode == "included":
            require(set(reader) == {"mode"}, f"unexpected excluded reader for {name}")
        else:
            require(set(reader) == {"mode", "implementation"} and isinstance(reader["implementation"], dict)
                    and set(reader["implementation"]) == {"id", "version"}
                    and all(nonempty(value) for value in reader["implementation"].values()),
                    f"preinstalled reader for {name} requires implementation identity and version")
    require(len(modes) == 1, "preinstalled-reader exclusion must be symmetric across DocAI and baseline")


def validate_input(value: dict[str, Any]) -> None:
    require(set(value) == {
        "schemaVersion", "scope", "docaiMessaging", "tokenizer", "targetModel", "tokenBudget",
        "readerAccounting", "formatSpecificInstructions", "tasks",
    }, "invalid task corpus fields")
    require(value["schemaVersion"] == "1.0.0" and value["scope"] in ("storefront-operation-pilot", "workflow-retrieval-pilot", "routing-retrieval-pilot")
            and value["docaiMessaging"] in ("0.17.1", "1.0.0"), "unregistered task corpus scope")
    require(value["tokenizer"] == TOKENIZER and value["targetModel"] is None, "tokenizer must be pinned o200k_base")
    require(type(value["tokenBudget"]) is int and value["tokenBudget"] > 0, "invalid token budget")
    require((TOOL_DIR / "token-evidence-requirements.txt").read_bytes() == b"tiktoken==0.13.0\n",
            "token evidence requirements must pin tiktoken 0.13.0")
    validate_reader_accounting(value["readerAccounting"])
    instructions = value["formatSpecificInstructions"]
    require(isinstance(instructions, dict) and set(instructions) == set(RUNS)
            and all(nonempty(text) for text in instructions.values()),
            "every representation requires its format-specific instructions")
    tasks = value["tasks"]
    require(isinstance(tasks, list) and tasks, "task corpus must be nonempty")
    ids = set()
    workflow = value["scope"] == "workflow-retrieval-pilot"
    routing = value["scope"] == "routing-retrieval-pilot"
    for task in tasks:
        common = {"id", "taskClass", "selectionInput", "expectedOperation", "taskPrompt", "expectedCodeContext"}
        optional = {"expectedWorkflow", "expectedIdentity", "expectedReason", "sourceId"} if routing else set()
        required = common | ({"conventionPolicy", "selectedSupplemental", "controlGroup"} if workflow or routing else set())
        if routing:
            required |= {"layout", "routingPolicy", "profilePolicy"}
        require(isinstance(task, dict) and required <= set(task) <= required | optional, "invalid task fields")
        require(all(nonempty(task[field]) for field in ("id", "taskClass", "taskPrompt"))
                and isinstance(task["expectedCodeContext"], str), "invalid task context")
        require(task["id"] not in ids, f"duplicate task id: {task['id']}")
        ids.add(task["id"])
        selector = task["selectionInput"]
        require(isinstance(selector, dict) and len(selector) == 1
                and all(key in (("operation", "workflow", "sourceId", "intent", "message") if routing
                                else ("operation", "workflow") if workflow else ("operation", "message"))
                        and nonempty(item) for key, item in selector.items()),
                "pilot task needs one supported exact selector")
        if routing:
            require(task["layout"] in ("direct", "sharded", "unprojected-direct", "workflow-overlap", "unprojected-overlap")
                    and task["routingPolicy"] in ("exact", "load-all")
                    and task["profilePolicy"] in ("supported", "full-fallback")
                    and task["conventionPolicy"] == "whole" and task["selectedSupplemental"] == []
                    and (task["controlGroup"] is None or nonempty(task["controlGroup"])),
                    "invalid routing control")
            require((task["routingPolicy"] == "load-all") == ("intent" in selector), "routing selector policy mismatch")
            if "expectedWorkflow" in task:
                require(nonempty(task["expectedWorkflow"]) and task["expectedOperation"] is None
                        and task["profilePolicy"] == "supported" and "expectedIdentity" not in task
                        and (task["routingPolicy"] == "load-all" or selector.get("workflow") == task["expectedWorkflow"]),
                        "invalid workflow routing target")
            elif "expectedIdentity" in task:
                require(all(nonempty(task.get(key)) for key in ("sourceId", "expectedIdentity", "expectedReason"))
                        and task["expectedOperation"] is None and task["profilePolicy"] == "supported"
                        and (task["routingPolicy"] == "load-all" or selector.get("sourceId") == task["sourceId"]),
                        "invalid unprojected routing target")
            else:
                require(nonempty(task["expectedOperation"]) and (task["routingPolicy"] == "load-all"
                        or selector.get("operation") == task["expectedOperation"] or "message" in selector),
                        "invalid operation routing target")
        elif workflow:
            require(task["conventionPolicy"] in ("selective", "whole")
                    and (task["controlGroup"] is None or nonempty(task["controlGroup"]))
                    and isinstance(task["selectedSupplemental"], list)
                    and all(nonempty(item) for item in task["selectedSupplemental"])
                    and len(set(task["selectedSupplemental"])) == len(task["selectedSupplemental"]),
                    "invalid workflow retrieval control")
            require((task["expectedOperation"] is None and "workflow" in selector
                     and task["conventionPolicy"] == "whole") or
                    (nonempty(task["expectedOperation"]) and selector.get("operation") == task["expectedOperation"]),
                    "workflow task selector mismatch")
        else:
            require(nonempty(task["expectedOperation"]), "invalid expected operation")
    if routing:
        for group in {task["controlGroup"] for task in tasks if task["controlGroup"] is not None}:
            pair = [task for task in tasks if task["controlGroup"] == group]
            require(len(pair) == 2 and len({task["layout"] for task in pair}) == 2
                    and all({key: item for key, item in pair[0].items() if key not in ("id", "layout")}
                            == {key: item for key, item in other.items() if key not in ("id", "layout")} for other in pair[1:]),
                    f"routing control group {group} must compare the same task")
    if workflow:
        for group in {task["controlGroup"] for task in tasks if task["controlGroup"] is not None}:
            pair = [task for task in tasks if task["controlGroup"] == group]
            require(len(pair) == 2 and {task["conventionPolicy"] for task in pair} == {"selective", "whole"}
                    and all(pair[0][key] == pair[1][key] for key in
                            ("taskClass", "selectionInput", "expectedOperation", "taskPrompt", "expectedCodeContext", "selectedSupplemental")),
                    f"control group {group} must compare the same task")


def load_traces(input_path: Path) -> list[dict[str, Any]]:
    run = subprocess.run(["node", str(TOOL_DIR / "lib" / "complete-token-pilot.mjs"), str(input_path)],
                         check=False, capture_output=True, encoding="utf-8")
    require(run.returncode == 0, f"could not derive candidate retrievals: {run.stderr.strip()}")
    return json.loads(run.stdout)


def document_context(candidate: Path, documents: list[dict], run: str, virtual=False):
    payloads, metadata, raw_documents = [], [], []
    paths = set()
    for document in documents:
        relative = document["path"]
        unit = document.get("unit")
        identity = (relative, unit)
        require(identity not in paths and nonempty(relative) and "\n" not in relative
                and "\r" not in relative, "invalid or duplicate loaded document path")
        paths.add(identity)
        if run == "baseline" or virtual:
            require(set(document) == {"path", "text"} and isinstance(document["text"], str),
                    "baseline must expose normalized document bytes")
            raw = document["text"].encode("utf-8")
        else:
            require(set(document) in ({"path"}, {"path", "unit"}, {"path", "unit", "ranges"}),
                    "unexpected document substitution")
            document_path = (candidate / relative).resolve()
            require(document_path.is_relative_to(candidate) and relative.startswith(f"{run}/"),
                    "loaded document escapes its profile")
            raw = document_path.read_bytes()
            if unit is not None:
                require(relative == f"{run}/CONVENTIONS.md" and unit in ("selected-sections", "whole-fallback"),
                        "invalid convention retrieval unit")
                if unit == "selected-sections":
                    ranges = document.get("ranges")
                    require(isinstance(ranges, list) and len(ranges) >= 2, "missing convention byte ranges")
                    end_previous = 0
                    chunks = []
                    for pair in ranges:
                        require(isinstance(pair, list) and len(pair) == 2 and all(type(n) is int for n in pair),
                                "invalid convention byte range")
                        start, end = pair
                        require(0 <= end_previous <= start < end <= len(raw), "overlapping or invalid convention byte ranges")
                        chunks.append(raw[start:end])
                        end_previous = end
                    raw = b"".join(chunks)
                else:
                    require("ranges" not in document, "whole fallback cannot omit bytes")
            else:
                require("ranges" not in document, "unidentified partial document")
        raw.decode("utf-8", errors="strict")
        record = {"path": relative, "bytes": len(raw), "sha256": sha256_bytes(raw)}
        if run == "baseline":
            record["normalizedText"] = document["text"]
        elif virtual:
            record["fixtureText"] = document["text"]
        if unit is not None:
            record["unit"] = unit
            if "ranges" in document:
                record["ranges"] = document["ranges"]
        label = relative if unit is None else f"{relative}#{unit}"
        header = f"DOCUMENT path={label} bytes={len(raw)} digest={record['sha256']}\n".encode("utf-8")
        payloads.append(header + raw + b"\nEND DOCUMENT\n")
        metadata.append(record)
        raw_documents.append(raw)
    require(bool(payloads), "empty document context")
    return b"".join(payloads), metadata, raw_documents


def assemble(candidate: Path, config: dict, task: dict, run: str, trace: dict):
    documents, metadata, raw_documents = document_context(candidate, trace["loadedDocuments"], run, config["scope"] == "routing-retrieval-pilot")
    tool_result = {key: value for key, value in trace.items() if key != "loadedDocuments"}
    tool_result["loadedDocumentPaths"] = [item["path"] for item in metadata]
    if config["scope"] == "workflow-retrieval-pilot":
        tool_result["loadedDocumentUnits"] = [{key: item[key] for key in ("path", "unit", "ranges") if key in item}
                                             for item in metadata]
    shared = {key: task[key] for key in ("selectionInput", "taskPrompt", "expectedCodeContext")}
    payloads = {
        "shared-task-context": canonical_json(shared).encode("utf-8"),
        "format-specific-instructions": config["formatSpecificInstructions"][run].encode("utf-8"),
        "retrieval-tool-result-context": canonical_json(tool_result).encode("utf-8"),
        "loaded-document-context": documents,
    }
    framed = {name: frame(name, payload) for name, payload in payloads.items()}
    envelope = b"".join(framed.values())
    record = {"trace": tool_result, "loadedDocuments": metadata}
    return record, framed, envelope, raw_documents


def measure(record: dict, framed: dict, envelope: bytes, raw_documents: list[bytes], encoding):
    for document, raw in zip(record["loadedDocuments"], raw_documents):
        document["tokens"] = token_count(encoding, raw)
    counts = {field: token_count(encoding, framed[label]) for field, label in COMPONENTS.items()}
    total = token_count(encoding, envelope)
    component_sum = sum(counts.values())
    return {
        **record,
        "measurement": {
            "envelopeBytes": len(envelope), "envelopeSha256": sha256_bytes(envelope),
            **counts, "componentTokenSum": component_sum, "boundaryTokenDelta": total - component_sum,
        },
        "totalTaskInputTokens": total,
    }


def validate_record(record: dict, envelope: bytes, observed: dict) -> dict:
    require(isinstance(observed, dict)
            and set(observed) == {"trace", "loadedDocuments", "measurement", "totalTaskInputTokens"}
            and observed["trace"] == record["trace"], "recorded retrieval trace is stale")
    documents = observed["loadedDocuments"]
    require(isinstance(documents, list) and len(documents) == len(record["loadedDocuments"]), "recorded documents are stale")
    for actual, expected in zip(documents, record["loadedDocuments"]):
        require(isinstance(actual, dict) and set(actual) == {*expected, "tokens"}
                and all(actual[key] == value for key, value in expected.items())
                and type(actual["tokens"]) is int and actual["tokens"] >= 0, "recorded document metadata is stale")
    metadata = observed["measurement"]
    require(isinstance(metadata, dict) and set(metadata) == {
        "envelopeBytes", "envelopeSha256", *COMPONENTS, "componentTokenSum", "boundaryTokenDelta",
    } and metadata["envelopeBytes"] == len(envelope)
            and metadata["envelopeSha256"] == sha256_bytes(envelope), "recorded envelope is stale")
    require(all(type(metadata[key]) is int and metadata[key] > 0 for key in COMPONENTS)
            and type(metadata["componentTokenSum"]) is int
            and metadata["componentTokenSum"] == sum(metadata[key] for key in COMPONENTS)
            and type(metadata["boundaryTokenDelta"]) is int
            and type(observed["totalTaskInputTokens"]) is int and observed["totalTaskInputTokens"] > 0
            and observed["totalTaskInputTokens"] == metadata["componentTokenSum"] + metadata["boundaryTokenDelta"],
            "invalid recorded token arithmetic")
    return observed


def summarize(tasks: list[dict]) -> tuple[dict, dict]:
    aggregates = {}
    for run in RUNS:
        totals = [task["runs"][run]["totalTaskInputTokens"] for task in tasks]
        aggregates[run] = {"p50": nearest_rank(totals, .50), "p95": nearest_rank(totals, .95), "maximum": max(totals)}
    comparisons = {}
    for measured, baseline in (("full", "baseline"), ("compact", "baseline"), ("compact", "full")):
        deltas = {task["id"]: task["runs"][measured]["totalTaskInputTokens"] - task["runs"][baseline]["totalTaskInputTokens"]
                  for task in tasks}
        aggregate_deltas = {key: aggregates[measured][key] - aggregates[baseline][key] for key in aggregates[measured]}
        comparisons[f"{measured}Vs{baseline.title()}"] = {
            "taskDeltas": deltas, "aggregateDeltas": aggregate_deltas,
            "regressedTasks": [name for name, delta in deltas.items() if delta > 0],
            "regressedAggregates": [name for name, delta in aggregate_deltas.items() if delta > 0],
            "allMeasuredTotalsLower": all(delta < 0 for delta in [*deltas.values(), *aggregate_deltas.values()]),
        }
    return aggregates, comparisons


def build(input_path: Path, raw_input: bytes, config: dict, encoding=None, recorded=None) -> dict:
    candidate = input_path.parent.parent.resolve()
    manifest = read_json(candidate / "source" / "projection-input-manifest.json")[1]
    require(manifest.get("docaiMessaging") == config["docaiMessaging"], "measurement version differs from projection")
    traces = load_traces(input_path)
    require([trace["id"] for trace in traces] == [task["id"] for task in config["tasks"]], "trace task mismatch")
    if recorded is not None:
        require(isinstance(recorded.get("tasks"), list)
                and [task.get("id") for task in recorded["tasks"]] == [task["id"] for task in config["tasks"]],
                "recorded tasks are stale")
    tasks = []
    for index, (task, trace) in enumerate(zip(config["tasks"], traces)):
        runs = {}
        for run in RUNS:
            record, framed, envelope, raw_documents = assemble(candidate, config, task, run, trace["runs"][run])
            runs[run] = measure(record, framed, envelope, raw_documents, encoding) if recorded is None else validate_record(
                record, envelope, recorded["tasks"][index]["runs"][run])
        tasks.append({**task, "runs": runs})
    aggregates, comparisons = summarize(tasks)
    workflow = config["scope"] == "workflow-retrieval-pilot"
    routing = config["scope"] == "routing-retrieval-pilot"
    controls = {}
    if workflow:
        for group in sorted({task["controlGroup"] for task in tasks if task["controlGroup"] is not None}):
            selective, whole = (next(task for task in tasks if task["controlGroup"] == group
                                     and task["conventionPolicy"] == policy) for policy in ("selective", "whole"))
            require(selective["runs"]["baseline"] == whole["runs"]["baseline"], "control baseline differs")
            controls[group] = {run: selective["runs"][run]["totalTaskInputTokens"] - whole["runs"][run]["totalTaskInputTokens"]
                               for run in RUNS}
    routing_controls = {}
    if routing:
        for group in sorted({task["controlGroup"] for task in tasks if task["controlGroup"] is not None}):
            first, second = [task for task in tasks if task["controlGroup"] == group]
            require(first["runs"]["baseline"] == second["runs"]["baseline"], "routing control baseline differs")
            routing_controls[group] = {"firstLayout": first["layout"], "secondLayout": second["layout"],
                "secondMinusFirst": {run: second["runs"][run]["totalTaskInputTokens"] - first["runs"][run]["totalTaskInputTokens"]
                                     for run in RUNS}}
    return {
        "schemaVersion": config["schemaVersion"], "scope": config["scope"], "docaiMessaging": config["docaiMessaging"],
        "generatedBy": {"tool": "build-token-evidence.py", "version": "1.0.0"},
        "measurementInput": {"path": input_path.name, "sha256": sha256_bytes(raw_input)},
        "tokenizer": config["tokenizer"], "targetModel": config["targetModel"], "tokenBudget": config["tokenBudget"],
        "evaluatedProfiles": ["full", "compact"],
        "readerAccounting": config["readerAccounting"], "formatSpecificInstructions": config["formatSpecificInstructions"],
        "readerAccountingBoundary": "Executable retrieval and validation tooling runs outside the input envelope for every representation; all format-specific instructions and retrieval tool-result context are included. A preinstalled-reader exclusion requires named and versioned implementations on every side.",
        "retrievalUnitPolicy": ("Routing controls load exact whole-file units from restamped synthetic recipe layouts; profile fallback includes both entry and target INDEX files." if routing else
            "DocAI loads complete selected channel and workflow files. Selective convention units use exact source byte ranges; a subsequent whole-file fallback counts both retrievals. The baseline loads the selected authoritative context and reference material." if workflow else
            "DocAI loads complete selected channel files and whole conventions for these tasks. The baseline loads selected reference-resolved operation and behavior units."),
        "normalizationBoundary": ("Routing controls use exact UTF-8 bytes of validated and restamped synthetic layouts, with logical catalog rows and non-index contract prefixes compared to the candidate. Baseline selected JSON is reserialized with exact numbers and source member order. Envelope framing and canonical JSON tool results use UTF-8 and LF." if routing else
            "DocAI document bytes are unchanged. Baseline selected JSON is reserialized with exact numbers and source member order. Envelope framing and canonical JSON tool results use UTF-8 and LF."),
        "baselineRepresentation": ("Selected source-resolved AsyncAPI/behavior or synthetic context facts; unprojected routing uses the explicit synthetic marker fact, not an AsyncAPI contract." if routing else
            "Selected authoritative synthetic context configuration, including workflow closure, operation defaults and relevant supplemental reference content; these source operations have no AsyncAPI document." if workflow else
            "Selected reference-resolved AsyncAPI 3.1.0 operation plus authoritative common and operation-specific behavior configuration."),
        "tasks": tasks, "aggregates": aggregates, "comparisons": comparisons,
        **({"conventionControls": controls} if workflow else {}),
        **({"routingControls": routing_controls} if routing else {}),
        "cacheOrBilledTokenSavings": False,
    }


def render_results(evidence: dict) -> str:
    workflow = evidence["scope"] == "workflow-retrieval-pilot"
    routing = evidence["scope"] == "routing-retrieval-pilot"
    lines = [
        "# Catalog routing and profile fallback token measurement" if routing else "# Workflow and convention retrieval token measurement" if workflow else "# Storefront operation token measurement pilot", "",
        ("These bounded synthetic routing controls compare validated direct/sharded layouts and load-all/profile fallback. Compared layouts may change more than one catalog form, so their deltas apply to the combined layouts. The original candidate contract-file prefixes and logical Sources, Operations and Workflows rows are checked against each layout. The synthetic unprojected markers establish fixture routing facts only. These measurements do not establish publication readiness." if routing else
         "This bounded Task 14 checkpoint measures required and supplemental workflow closure, direct workflow retrieval and reference selection. Catalog-form controls and publication-wide optimization evidence remain pending." if workflow else
         "This is a bounded Task 14 checkpoint for the reviewed storefront operations. It records complete task input totals for these four tasks; workflow retrieval, catalog-form controls and publication-wide optimization evidence remain pending."), "",
        "Tokenizer: tiktoken 0.13.0 / o200k_base. No target model or provider usage is asserted. The raw input budget is " + str(evidence["tokenBudget"]) + " tokens.", "",
        (("Each run counts the exact UTF-8 framed prompt/code context, format-specific instructions, canonical JSON tool result and loaded document context as one envelope. " if routing else
         "Each run counts the exact UTF-8 framed prompt/code context, format-specific instructions, canonical JSON tool result and loaded document context as one envelope. " if workflow else "Each run counts the exact UTF-8 framed task prompt/code context, format-specific instructions, canonical JSON retrieval tool result and loaded document context as one concatenated envelope. ") +
         ("Routing layouts are materialized from existing valid recipes and restamped in temporary roots. The unprojected marker is a synthetic fixture fact. A full-profile fallback charges the entry compact INDEX and all selected full documents." if routing else
          "The source-compared synthetic operations have no AsyncAPI source; the baseline selects the authoritative workflow, operation defaults and reference facts from the context configuration. Selective retrieval is an experimental control using the already audited source closure, not a publication claim. Where supplemental workflow retrieval triggers whole-CONVENTIONS, the initial selective bytes and the subsequent whole file are both counted." if workflow else
          "Standalone component token counts can differ from the concatenated total at boundaries. The baseline contains reference-resolved selected AsyncAPI operation/message/reply contracts plus the selected authoritative behavior and common conventions; unrelated operations and messages are omitted. DocAI loads the whole selected channel and all conventions for these tasks.") +
         " The reader accounting mode is " + evidence["readerAccounting"]["full"]["mode"] + " for all three representations. Executable retrieval and validation tools run outside the envelope on both sides; their format-specific instructions and tool results are counted in full. No billed-token or cache claim is made."), "",
        "| Task | Full | Compact | Baseline | Compact − full | Compact − baseline |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for task in evidence["tasks"]:
        full, compact, baseline = (task["runs"][run]["totalTaskInputTokens"] for run in RUNS)
        lines.append(f"| {task['id']} | {full} | {compact} | {baseline} | {compact-full:+d} | {compact-baseline:+d} |")
    lines.extend(["", "| Statistic | Full | Compact | Baseline |", "|---|---:|---:|---:|"])
    for key in ("p50", "p95", "maximum"):
        lines.append("| " + key + " | " + " | ".join(str(evidence["aggregates"][run][key]) for run in RUNS) + " |")
    if routing:
        lines.extend(["", "## Routing layout controls", "", "Second layout minus first layout (negative means lower).", "",
                      "| Same task | First → second | Full | Compact | Baseline |", "|---|---|---:|---:|---:|"])
        for group, item in evidence["routingControls"].items():
            lines.append(f"| {group} | {item['firstLayout']} → {item['secondLayout']} | "
                         + " | ".join(f"{item['secondMinusFirst'][run]:+d}" for run in RUNS) + " |")
    if workflow:
        lines.extend(["", "## Convention retrieval controls", "", "Selective minus whole-first total input tokens (negative means lower).", "",
                      "| Same task | Full | Compact | Baseline |", "|---|---:|---:|---:|"])
        for group, values in evidence["conventionControls"].items():
            lines.append("| " + group + " | " + " | ".join(f"{values[run]:+d}" for run in RUNS) + " |")
    lines.extend(["", "## Regressions and scope", ""])
    for name, comparison in evidence["comparisons"].items():
        tasks = ", ".join(comparison["regressedTasks"]) or "none"
        stats = ", ".join(comparison["regressedAggregates"]) or "none"
        lines.append(f"- {name}: increased task totals = {tasks}; increased aggregates = {stats}.")
    over_budget = [f"{task['id']} ({run})" for task in evidence["tasks"] for run in RUNS
                   if task["runs"][run]["totalTaskInputTokens"] > evidence["tokenBudget"]]
    lines.extend(["", "Over-budget runs: " + (", ".join(over_budget) or "none") + ".", "",
                  "The pilot does not authorize an unqualified publication-wide savings claim. Detailed per-run context, token breakdown and byte digests are recorded in " + ("[routing-retrieval-runs.json](routing-retrieval-runs.json)." if routing else "[workflow-retrieval-runs.json](workflow-retrieval-runs.json)." if workflow else "[retrieval-runs.json](retrieval-runs.json).") + "", ""])
    return "\n".join(lines)


def json_bytes(value: dict) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def evaluation_paths(input_path: Path, scope: str) -> tuple[Path, Path]:
    names = {
        "storefront-operation-pilot": ("retrieval-runs.json", "RESULTS.md"),
        "workflow-retrieval-pilot": ("workflow-retrieval-runs.json", "WORKFLOW-RESULTS.md"),
        "routing-retrieval-pilot": ("routing-retrieval-runs.json", "ROUTING-RESULTS.md"),
    }
    return tuple(input_path.parent / name for name in names[scope])


def verified_evaluation(input_path: Path, encoding, offline: bool) -> tuple[dict, dict]:
    raw, config = read_json(input_path)
    validate_input(config)
    evidence_path, results_path = evaluation_paths(input_path, config["scope"])
    existing = read_json(evidence_path)[1] if offline else None
    evidence = build(input_path, raw, config, encoding, existing)
    require(evidence_path.read_bytes() == json_bytes(evidence)
            and results_path.read_bytes() == render_results(evidence).encode("utf-8"),
            f"recorded measurement evidence is stale: {input_path.name}")
    bindings = {file.name: sha256_bytes(file.read_bytes()) for file in (input_path, evidence_path, results_path)}
    return evidence, bindings


def verified_legacy_evaluation(offline: bool, candidate: Path, version: str) -> tuple[dict, dict]:
    core = candidate / "core" if version == "1.0.0" else TOOL_DIR.parent / "fixtures" / "core" / "v0.17.1"
    legacy = core / "evaluations" / "source-shards"
    builder = TOOL_DIR / "build-source-shard-token-evidence.py"
    if offline:
        result = subprocess.run([sys.executable, str(builder), "--validate", str(legacy / "measurement-input.json")],
                                capture_output=True, text=True)
        require(result.returncode == 0, f"legacy source shard evidence failed: {result.stderr.strip()}")
    else:
        with tempfile.TemporaryDirectory(prefix="docai-token-summary-") as temporary:
            root = Path(temporary)
            shutil.copytree(legacy, root, dirs_exist_ok=True)
            result = subprocess.run([sys.executable, str(builder), str(root / "measurement-input.json")],
                                    capture_output=True, text=True)
            require(result.returncode == 0, f"legacy source shard recount failed: {result.stderr.strip()}")
            for name in ("retrieval-runs.json", "RESULTS.md"):
                require((root / name).read_bytes() == (legacy / name).read_bytes(),
                        f"legacy source shard recount differs: {name}")
    files = ("measurement-input.json", "retrieval-runs.json", "RESULTS.md")
    bindings = {name: sha256_bytes((legacy / name).read_bytes()) for name in files}
    return read_json(legacy / "retrieval-runs.json")[1], bindings


def reader_controls(config: dict) -> dict:
    def preinstalled(name):
        return {"mode": "preinstalled", "implementation": {"id": name + "-reader", "version": "1.0.0"}}

    included = deepcopy(config)
    included["readerAccounting"] = {run: {"mode": "included"} for run in RUNS}
    symmetric = deepcopy(included)
    symmetric["readerAccounting"] = {run: preinstalled(run) for run in RUNS}
    docai_only = deepcopy(included)
    for run in ("full", "compact"):
        docai_only["readerAccounting"][run] = preinstalled(run)
    baseline_only = deepcopy(included)
    baseline_only["readerAccounting"]["baseline"] = preinstalled("baseline")
    missing_version = deepcopy(symmetric)
    del missing_version["readerAccounting"]["full"]["implementation"]["version"]
    hidden_instructions = deepcopy(symmetric)
    hidden_instructions["formatSpecificInstructions"]["baseline"] = ""
    results = {}
    for name, control in {
        "included": included, "symmetricPreinstalled": symmetric,
        "docaiOnlyExclusion": docai_only, "baselineOnlyExclusion": baseline_only,
        "missingReaderVersion": missing_version, "hiddenInstructions": hidden_instructions,
    }.items():
        try:
            validate_input(control)
            results[name] = True
        except EvidenceError:
            results[name] = False
    require(results == {"included": True, "symmetricPreinstalled": True, "docaiOnlyExclusion": False,
                        "baselineOnlyExclusion": False, "missingReaderVersion": False, "hiddenInstructions": False},
            "reader accounting controls disagree with the intended symmetric boundary")
    return results


def integrated_summary(input_path: Path, encoding, offline: bool) -> dict:
    files = {"storefront": "tasks.json", "workflow": "workflow-tasks.json", "routing": "routing-tasks.json"}
    require(input_path.name == files["storefront"], "integrated evidence entry must be tasks.json")
    evaluations, bindings = {}, {}
    for name, filename in files.items():
        evaluations[name], bindings[name] = verified_evaluation(input_path.parent / filename, encoding, offline)
    version = evaluations["storefront"]["docaiMessaging"]
    legacy, bindings["sourceShards"] = verified_legacy_evaluation(offline, input_path.parent.parent, version)
    require(all(record["docaiMessaging"] == version for record in [*evaluations.values(), legacy]),
            "integrated artifacts use different DocAI Messaging versions")
    require(all(item["tokenizer"] == TOKENIZER and item["targetModel"] is None for item in [*evaluations.values(), legacy]),
            "integrated artifacts use different tokenizers or target model")
    require(all(item["cacheOrBilledTokenSavings"] is False for item in evaluations.values())
            and legacy["claim"]["cacheOrBilledTokenSavings"] is False, "cache evidence is outside this measured scope")
    tasks = [{**task, "id": f"{scope}/{task['id']}"} for scope, record in evaluations.items() for task in record["tasks"]]
    required_classes = {"SEND construction", "RECEIVE handling", "reply handling", "failure recovery", "workflow completion"}
    classes = sorted({task["taskClass"] for task in tasks})
    require(required_classes <= set(classes), "representative task classes are missing")
    aggregates, comparisons = summarize(tasks)
    route_types = ("Sources", "Operations", "Workflows", "Unprojected Operations")
    forms = {kind: set() for kind in route_types}
    false_positives = {}
    load_all = {}
    for task in tasks:
        for profile in ("full", "compact"):
            run = task["runs"][profile]
            trace = run["trace"]
            for kind in route_types:
                forms[kind].add(trace["catalogForms"][kind])
                considered = trace["consideredRootRows"][kind]
                loaded = trace["loadedIndexShards"][kind]
                require(set(loaded) <= set(considered), f"unconsidered loaded shard: {task['id']} {kind}")
                false = trace["falsePositiveIndexShards"][kind]
                require(set(false) <= set(loaded), f"false-positive shard was not loaded: {task['id']} {kind}")
                if false and kind not in false_positives:
                    false_positives[kind] = {"task": task["id"], "profile": profile, "paths": false}
            if trace["loadAllFallback"] and task["id"].startswith("routing/"):
                kind = ("Workflows" if "expectedWorkflow" in task else "Unprojected Operations"
                        if "expectedIdentity" in task else "Operations")
                considered = trace["consideredRootRows"][kind]
                loaded = trace["loadedIndexShards"][kind]
                require(set(considered) == set(loaded) and bool(loaded), f"load-all omitted a shard: {task['id']}")
                if kind not in load_all or len(loaded) > len(load_all[kind]["paths"]):
                    load_all[kind] = {"task": task["id"], "profile": profile, "paths": loaded}
    for kind, observed in forms.items():
        require({"direct", "sharded"} <= observed, f"missing direct or sharded form: {kind}")
    require(set(false_positives) == set(route_types), "missing false-positive catalog kind")
    legacy_all = next(task for task in legacy["tasks"] if task["runs"]["sharded"]["loadAllSources"])
    legacy_run = legacy_all["runs"]["sharded"]
    require(set(legacy_run["consideredRootRows"]) == set(legacy_run["loadedSourceShards"]), "legacy source load-all omitted a shard")
    load_all["Sources"] = {"task": "sourceShards/" + legacy_all["id"], "profile": "full", "paths": legacy_run["loadedSourceShards"]}
    require(set(load_all) == set(route_types), "missing load-all catalog kind")
    legacy_exact = next(task["runs"]["sharded"] for task in legacy["tasks"] if task["runs"]["sharded"]["transitiveSourceShards"])
    fallback = next(task for task in evaluations["routing"]["tasks"] if task["id"] == "full-profile-fallback")
    full, compact = fallback["runs"]["full"], fallback["runs"]["compact"]
    require(compact["trace"]["fullProfileFallback"] and compact["trace"]["profileFallbackDecision"]["selectedRoot"] == "full"
            and compact["loadedDocuments"][0]["path"] == "compact/INDEX.md"
            and compact["loadedDocuments"][1:] == full["loadedDocuments"], "profile fallback evidence is incomplete")
    workflow = {task["id"]: task for task in evaluations["workflow"]["tasks"]}
    required = workflow["alpha-required-selective"]["runs"]["full"]
    supplemental = workflow["alpha-supplemental-selective"]["runs"]["full"]
    direct = workflow["alpha-direct-workflow"]["runs"]["full"]
    reference = workflow["middle-reference"]["runs"]["full"]
    require(required["trace"]["selectedOperations"] == ["a-operation", "m-operation"]
            and required["trace"]["requiredContextPaths"] == ["workflows/alpha-delivery.md"]
            and not required["trace"]["conventionSelection"]["wholeFile"], "required workflow closure measurement is incomplete")
    units = [document["unit"] for document in supplemental["loadedDocuments"] if document.get("unit")]
    require(units == ["selected-sections", "whole-fallback"]
            and supplemental["trace"]["conventionSelection"]["workflowFallbacks"] == ["workflows/alpha-observability.md"]
            and direct["trace"]["conventionSelection"]["wholeFileReason"] == "direct-workflow"
            and not reference["trace"]["conventionSelection"]["wholeFile"], "workflow fallback measurements are incomplete")
    controls = evaluations["workflow"]["conventionControls"]
    require({"required-workflow", "supplemental-workflow"} <= controls.keys()
            and all(control["baseline"] == 0 for control in controls.values()), "missing same-task convention cost controls")
    run_count = sum(len(task["runs"]) for task in tasks)
    for task in tasks:
        for measured in task["runs"].values():
            require(all(measured["measurement"][field] > 0 for field in COMPONENTS), "missing measured task context")
    sample = evaluations["storefront"]["tasks"][0]["runs"]
    facts = {
        "conventionCosts": controls,
        "workflowFallbacks": {
            "requiredOperations": required["trace"]["selectedOperations"],
            "requiredPaths": required["trace"]["requiredContextPaths"],
            "supplementalPaths": supplemental["trace"]["conventionSelection"]["workflowFallbacks"],
            "supplementalUnits": units, "directWholeFile": direct["trace"]["conventionSelection"]["wholeFile"],
            "referenceWholeFile": reference["trace"]["conventionSelection"]["wholeFile"],
        },
        "catalogForms": {kind: sorted(observed) for kind, observed in forms.items()},
        "falsePositiveShards": false_positives,
        "loadAllShards": load_all,
        "sourceTransitiveClosure": {"paths": legacy_exact["transitiveSourceShards"], "fixedPoint": legacy_exact["fixedPoint"]},
        "profileFallback": {"entryPath": compact["loadedDocuments"][0]["path"], "selectedRoot": "full",
                            "targetPaths": [item["path"] for item in full["loadedDocuments"]],
                            "fullTokens": full["totalTaskInputTokens"], "fallbackTokens": compact["totalTaskInputTokens"],
                            "delta": compact["totalTaskInputTokens"] - full["totalTaskInputTokens"]},
        "taskTotals": {"taskClasses": classes, "taskCount": len(tasks), "runCount": run_count, "aggregates": aggregates,
                       "sourceShardAggregates": legacy["aggregates"]},
        "regressions": {name: {"tasks": value["regressedTasks"], "aggregates": value["regressedAggregates"],
                               "allMeasuredTotalsLower": value["allMeasuredTotalsLower"]} for name, value in comparisons.items()},
        "routingControls": evaluations["routing"]["routingControls"],
        "cacheOrBilledTokenSavings": False,
        "accounting": {"runCount": run_count, "sampleTask": "construct-create-order",
                       "sample": {name: {**run["measurement"], "totalTaskInputTokens": run["totalTaskInputTokens"]}
                                  for name, run in sample.items()}},
        "readerControls": reader_controls(read_json(input_path)[1]),
        "projectionIdentities": {
            scope: [dict(zip(("projectionId", "projectionDigest"), pair)) for pair in sorted({
                (run["trace"]["identity"]["projectionId"], run["trace"]["identity"]["projectionDigest"])
                for task in record["tasks"] for name, run in task["runs"].items() if name != "baseline"
            })] for scope, record in evaluations.items()
        },
    }
    per_task = [{"id": task["id"], "taskClass": task["taskClass"],
                 "totals": {name: run["totalTaskInputTokens"] for name, run in task["runs"].items()}}
                for task in tasks]
    return {
        "schemaVersion": "1.0.0", "docaiMessaging": version, "tokenizer": TOKENIZER,
        "targetModel": None, "artifactBindings": bindings,
        "scope": "complete-candidate measured scenario corpus; source-shard controls are separate",
        "facts": facts, "tasks": per_task,
        "sourceShardTasks": [{"id": task["id"], "totals": {name: run["totalTaskInputTokens"] for name, run in task["runs"].items()}}
                             for task in legacy["tasks"]],
        "scopeAggregates": {name: record["aggregates"] for name, record in evaluations.items()},
    }


def render_summary(evidence: dict) -> str:
    facts = evidence["facts"]
    release = evidence["docaiMessaging"] == "1.0.0"
    core_path = "core" if release else "../../core/v0.17.1"
    corpus_path = '"$CORPUS_ROOT"' if release else "docai-messaging/fixtures/complete-candidates/v0.17.1"
    lines = [
        f"# Token Measurement Evidence — {evidence['docaiMessaging']} candidate", "",
        "This versioned out-of-band artifact integrates 25 candidate measurement tasks and two separately scoped Core Source Shard controls. It records total task input for the measured scenarios. It does not advertise publication-wide, provider-billed or cache savings.", "",
        "Tokenizer: tiktoken 0.13.0, o200k_base; target model: unspecified. Candidate budget: 8192 raw input tokens. Core Source Shard controls use their own 4096-token budget. Every candidate task has full, compact and baseline runs. Repeated control tasks are intentionally scenario-weighted in the combined nearest-rank aggregates; baseline representations differ by scope and results do not estimate a production distribution.", "",
        "## Source and accounting boundary", "",
        f"The [storefront results](evaluations/RESULTS.md) use the selected reference-resolved AsyncAPI 3.1.0 contract and authoritative behavior; [workflow results](evaluations/WORKFLOW-RESULTS.md) use the source-compared synthetic context and reference facts; [routing results](evaluations/ROUTING-RESULTS.md) use restamped temporary validated fixture layouts and explicitly synthetic omitted-operation facts. Core [Source Shard controls]({core_path}/evaluations/source-shards/RESULTS.md) isolate source catalog selection and transitive provenance. The linked run artifacts retain task selections, exact document bytes or digests, source/projection identities, considered and loaded routes, required/supplemental paths, fallback traces and each component count.", "",
        "Executable tooling is outside the model input on every side. The shared task/code context, format-specific instructions, canonical retrieval tool result and loaded UTF-8 document units are framed and tokenized together. Preinstalled reader exclusion is accepted only for named/versioned implementations with the same boundary on every representation; instruction and tool-result context remains included. The actual measurements use included accounting. Full and compact use the same selected contract, with whole channel retrieval and explicit conventional or profile fallback when required.", "",
        "## Candidate per-task totals", "", "| Task | Full | Compact | Baseline |", "|---|---:|---:|---:|",
    ]
    for task in evidence["tasks"]:
        lines.append("| " + task["id"] + " | " + " | ".join(str(task["totals"][run]) for run in RUNS) + " |")
    lines.extend(["", "| Scope / statistic | Full | Compact | Baseline |", "|---|---:|---:|---:|"])
    for scope, aggregate in [("Combined", facts["taskTotals"]["aggregates"]), *evidence["scopeAggregates"].items()]:
        for key in ("p50", "p95", "maximum"):
            lines.append("| " + scope + " " + key + " | " + " | ".join(str(aggregate[run][key]) for run in RUNS) + " |")
    lines.extend(["", "## Core Source Shard controls", "", "| Task | Sharded | Direct |", "|---|---:|---:|"])
    for task in evidence["sourceShardTasks"]:
        lines.append(f"| {task['id']} | {task['totals']['sharded']} | {task['totals']['direct']} |")
    for key in ("p50", "p95", "maximum"):
        values = facts["taskTotals"]["sourceShardAggregates"]
        lines.append(f"| {key} | {values['sharded'][key]} | {values['direct'][key]} |")
    lines.extend(["", "## Routing and fallback coverage", "",
                  "| Catalog | Forms | False-positive witness | Load-all witness |", "|---|---|---|---|"])
    for kind, forms in facts["catalogForms"].items():
        false, all_ = facts["falsePositiveShards"][kind], facts["loadAllShards"][kind]
        lines.append(f"| {kind} | {', '.join(forms)} | {false['task']} | {all_['task']} |")
    lines.extend(["", "Required workflow selective minus whole-first inputs: " +
                  ", ".join(f"{key} {value:+d}" for key, value in facts["conventionCosts"]["required-workflow"].items()) + ".",
                  "Supplemental workflow selective minus whole-first inputs: " +
                  ", ".join(f"{key} {value:+d}" for key, value in facts["conventionCosts"]["supplemental-workflow"].items()) + ".",
                  f"Full-profile fallback charges {facts['profileFallback']['fallbackTokens']} tokens versus {facts['profileFallback']['fullTokens']} full-entry tokens. The earlier selected convention unit and subsequent whole fallback are both charged.",
                  "", "## Regression disclosure", ""])
    for name, result in facts["regressions"].items():
        lines.append(f"- {name}: increased tasks {len(result['tasks'])}; increased aggregate statistics {', '.join(result['aggregates']) or 'none'}. The exact task IDs and all comparison deltas are retained in the run and summary artifacts.")
    lines.extend(["", "The measured routing layouts change multiple catalog forms together. Their comparisons show the combined layout costs, and cannot establish savings for an individual feature in other tasks. Supplemental workflow fallback regresses relative to loading all conventions first; Core source-shard positive and negative controls retain their separate scoped decisions. No unqualified optimization or cache/billed-token claim is made.", "",
                  "## Reproduction", "",
                  "Install the pinned [requirements](../../../tools/token-evidence-requirements.txt) and run from the repository root:" + (" Set `CORPUS_ROOT` to this corpus directory." if release else ""), "",
                  "```sh",
                  f"python3 docai-messaging/tools/build-token-evidence.py --integrate --check {corpus_path}/evaluations/tasks.json",
                  "```", "",
                  "Omit `--check` to regenerate this integrated artifact after verifying the constituent measurements. `--integrate --validate` checks exact byte bindings, regenerated retrieval traces, counted-envelope hashes and recorded arithmetic without importing the tokenizer. Exact token recount is the pinned-environment check.", "",
                  "[Machine-readable integrated evidence](evaluations/evidence-summary.json) binds constituent artifact hashes and the coverage facts.", ""])
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--reader-control", action="store_true", help="evaluate reader accounting supplied as JSON on stdin")
    modes.add_argument("--validate-input", action="store_true", help="validate task and reader accounting input only")
    modes.add_argument("--validate", action="store_true", help="verify recorded input bytes, traces and arithmetic without tokenizer")
    modes.add_argument("--check", action="store_true", help="recompute exact token counts and compare committed evidence")
    parser.add_argument("--integrate", action="store_true", help="verify and integrate all versioned measurement artifacts")
    parser.add_argument("tasks", type=Path)
    args = parser.parse_args()
    try:
        input_path = args.tasks.resolve()
        raw, config = read_json(input_path)
        validate_input(config)
        if args.reader_control:
            control = json.load(sys.stdin)
            require(isinstance(control, dict) and set(control) == {"readerAccounting", "formatSpecificInstructions"},
                    "invalid reader control envelope")
            config.update(control)
            try:
                validate_input(config)
                accepted = True
            except EvidenceError:
                accepted = False
            print(json.dumps({"accepted": accepted}))
            return 0
        if args.validate_input:
            print("validated task corpus input")
            return 0
        encoding = None if args.validate else tokenizer_for(config["tokenizer"])
        if args.integrate:
            result = integrated_summary(input_path, encoding, args.validate)
            outputs = {input_path.parent / "evidence-summary.json": json_bytes(result),
                       input_path.parent.parent / "TOKEN-EVIDENCE.md": render_summary(result).encode("utf-8")}
        else:
            evidence_path, results_path = evaluation_paths(input_path, config["scope"])
            existing = read_json(evidence_path)[1] if args.validate else None
            result = build(input_path, raw, config, encoding, existing)
            outputs = {evidence_path: json_bytes(result), results_path: render_results(result).encode("utf-8")}
        if args.validate or args.check:
            for file, expected in outputs.items():
                require(file.read_bytes() == expected, f"recorded evidence is stale: {file.name}")
        else:
            for file, expected in outputs.items():
                file.write_bytes(expected)
        print(f"{'validated' if args.validate or args.check else 'built'} {len(result['tasks'])} pilot tasks")
        return 0
    except (EvidenceError, OSError, ValueError, KeyError, TypeError) as error:
        print(f"token evidence: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
