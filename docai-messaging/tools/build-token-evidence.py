#!/usr/bin/env python3
"""Build the initial complete-candidate total task input token evidence."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import subprocess
import sys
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
    require(value["schemaVersion"] == "1.0.0" and value["scope"] in ("storefront-operation-pilot", "workflow-retrieval-pilot")
            and value["docaiMessaging"] == "0.17.1", "unregistered task corpus scope")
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
    for task in tasks:
        require(isinstance(task, dict) and set(task) == {
            "id", "taskClass", "selectionInput", "expectedOperation", "taskPrompt", "expectedCodeContext",
            *({"conventionPolicy", "selectedSupplemental", "controlGroup"} if workflow else set()),
        }, "invalid task fields")
        require(all(nonempty(task[field]) for field in ("id", "taskClass", "taskPrompt"))
                and isinstance(task["expectedCodeContext"], str), "invalid task context")
        require(task["id"] not in ids, f"duplicate task id: {task['id']}")
        ids.add(task["id"])
        selector = task["selectionInput"]
        require(isinstance(selector, dict) and len(selector) == 1
                and all(key in (("operation", "workflow") if workflow else ("operation", "message"))
                        and nonempty(item) for key, item in selector.items()),
                "pilot task needs one supported exact selector")
        if workflow:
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


def document_context(candidate: Path, documents: list[dict], run: str):
    payloads, metadata, raw_documents = [], [], []
    paths = set()
    for document in documents:
        relative = document["path"]
        unit = document.get("unit")
        identity = (relative, unit)
        require(identity not in paths and nonempty(relative) and "\n" not in relative
                and "\r" not in relative, "invalid or duplicate loaded document path")
        paths.add(identity)
        if run == "baseline":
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
    documents, metadata, raw_documents = document_context(candidate, trace["loadedDocuments"], run)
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
    controls = {}
    if workflow:
        for group in sorted({task["controlGroup"] for task in tasks if task["controlGroup"] is not None}):
            selective, whole = (next(task for task in tasks if task["controlGroup"] == group
                                     and task["conventionPolicy"] == policy) for policy in ("selective", "whole"))
            require(selective["runs"]["baseline"] == whole["runs"]["baseline"], "control baseline differs")
            controls[group] = {run: selective["runs"][run]["totalTaskInputTokens"] - whole["runs"][run]["totalTaskInputTokens"]
                               for run in RUNS}
    return {
        "schemaVersion": config["schemaVersion"], "scope": config["scope"], "docaiMessaging": config["docaiMessaging"],
        "generatedBy": {"tool": "build-token-evidence.py", "version": "1.0.0"},
        "measurementInput": {"path": input_path.name, "sha256": sha256_bytes(raw_input)},
        "tokenizer": config["tokenizer"], "targetModel": config["targetModel"], "tokenBudget": config["tokenBudget"],
        "evaluatedProfiles": ["full", "compact"],
        "readerAccounting": config["readerAccounting"], "formatSpecificInstructions": config["formatSpecificInstructions"],
        "readerAccountingBoundary": "Executable retrieval and validation tooling runs outside the input envelope for every representation; all format-specific instructions and retrieval tool-result context are included. A preinstalled-reader exclusion requires named and versioned implementations on every side.",
        "retrievalUnitPolicy": ("DocAI loads complete selected channel and workflow files. Selective convention units use exact source byte ranges; a subsequent whole-file fallback counts both retrievals. The baseline loads the selected authoritative context and reference material." if workflow else
            "DocAI loads complete selected channel files and whole conventions for these tasks. The baseline loads selected reference-resolved operation and behavior units."),
        "normalizationBoundary": "DocAI document bytes are unchanged. Baseline selected JSON is reserialized with exact numbers and source member order. Envelope framing and canonical JSON tool results use UTF-8 and LF.",
        "baselineRepresentation": ("Selected authoritative synthetic context configuration, including workflow closure, operation defaults and relevant supplemental reference content; these source operations have no AsyncAPI document." if workflow else
            "Selected reference-resolved AsyncAPI 3.1.0 operation plus authoritative common and operation-specific behavior configuration."),
        "tasks": tasks, "aggregates": aggregates, "comparisons": comparisons,
        **({"conventionControls": controls} if workflow else {}),
        "cacheOrBilledTokenSavings": False,
    }


def render_results(evidence: dict) -> str:
    workflow = evidence["scope"] == "workflow-retrieval-pilot"
    lines = [
        "# Workflow and convention retrieval token measurement" if workflow else "# Storefront operation token measurement pilot", "",
        ("This bounded Task 14 checkpoint measures required and supplemental workflow closure, direct workflow retrieval and reference selection. Catalog-form controls and publication-wide optimization evidence remain pending." if workflow else
         "This is a bounded Task 14 checkpoint for the reviewed storefront operations. It records complete task input totals for these four tasks; workflow retrieval, catalog-form controls and publication-wide optimization evidence remain pending."), "",
        "Tokenizer: tiktoken 0.13.0 / o200k_base. No target model or provider usage is asserted. The raw input budget is " + str(evidence["tokenBudget"]) + " tokens.", "",
        (("Each run counts the exact UTF-8 framed prompt/code context, format-specific instructions, canonical JSON tool result and loaded document context as one envelope. " if workflow else "Each run counts the exact UTF-8 framed task prompt/code context, format-specific instructions, canonical JSON retrieval tool result and loaded document context as one concatenated envelope. ") +
         ("The source-compared synthetic operations have no AsyncAPI source; the baseline selects the authoritative workflow, operation defaults and reference facts from the context configuration. Selective retrieval is an experimental control using the already audited source closure, not a publication claim. Where supplemental workflow retrieval triggers whole-CONVENTIONS, the initial selective bytes and the subsequent whole file are both counted." if workflow else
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
                  "The pilot does not authorize an unqualified publication-wide savings claim. Detailed per-run context, token breakdown and byte digests are recorded in " + ("[workflow-retrieval-runs.json](workflow-retrieval-runs.json)." if workflow else "[retrieval-runs.json](retrieval-runs.json).") + "", ""])
    return "\n".join(lines)


def json_bytes(value: dict) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--validate-input", action="store_true", help="validate task and reader accounting input only")
    modes.add_argument("--validate", action="store_true", help="verify recorded input bytes, traces and arithmetic without tokenizer")
    modes.add_argument("--check", action="store_true", help="recompute exact token counts and compare committed evidence")
    parser.add_argument("tasks", type=Path)
    args = parser.parse_args()
    try:
        input_path = args.tasks.resolve()
        raw, config = read_json(input_path)
        validate_input(config)
        if args.validate_input:
            print("validated task corpus input")
            return 0
        workflow = config["scope"] == "workflow-retrieval-pilot"
        evidence_path = input_path.parent / ("workflow-retrieval-runs.json" if workflow else "retrieval-runs.json")
        results_path = input_path.parent / ("WORKFLOW-RESULTS.md" if workflow else "RESULTS.md")
        existing = read_json(evidence_path)[1] if args.validate else None
        encoding = None if args.validate else tokenizer_for(config["tokenizer"])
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
