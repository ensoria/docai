from __future__ import annotations

import hashlib
import importlib.metadata
import json
import math
from typing import Any


class EvidenceError(ValueError):
    pass


def sha256_bytes(value: bytes) -> str:
    return f"sha256:{hashlib.sha256(value).hexdigest()}"


def canonical_json(value: Any) -> str:
    return json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    )


def frame(label: str, payload: bytes) -> bytes:
    header = f"@@BEGIN {label} bytes={len(payload)}@@\n".encode("utf-8")
    footer = f"\n@@END {label}@@\n".encode("utf-8")
    return header + payload + footer


def tokenizer_for(value: dict[str, str]):
    try:
        import tiktoken
    except ModuleNotFoundError as error:
        raise EvidenceError(
            "tiktoken is not installed; install the pinned requirements for this artifact"
        ) from error
    installed = importlib.metadata.version(value["library"])
    if installed != value["version"]:
        raise EvidenceError(
            f"tiktoken version mismatch: expected {value['version']}, found {installed}"
        )
    encoding = tiktoken.get_encoding(value["encoding"])
    if encoding.name != value["encoding"]:
        raise EvidenceError(f"tokenizer encoding mismatch: {encoding.name}")
    return encoding


def token_count(encoding, value: bytes) -> int:
    try:
        text = value.decode("utf-8")
    except UnicodeDecodeError as error:
        raise EvidenceError("measurement component is not valid UTF-8") from error
    return len(encoding.encode(text, disallowed_special=()))


def nearest_rank(values: list[int], percentile: float) -> int:
    ordered = sorted(values)
    return ordered[math.ceil(percentile * len(ordered)) - 1]
