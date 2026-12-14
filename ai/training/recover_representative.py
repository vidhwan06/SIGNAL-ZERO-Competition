"""SZ-05B.3: fresh-directory, missing-slot-only recovery; no model imports."""
from __future__ import annotations

import argparse
from collections import Counter
import json
from pathlib import Path
import shutil
import sys
import time

import representative_dataset as dataset
from representative_dataset import checked_path, sha, write_json

VERSION = "sz05b3-recovery-v1"
MISSING = [25, 33, 39, 51, 59, 72, 78, 83, 107, 117, 120, 132, 138]
IDENTITY = ("index", "session", "sceneGroup", "split", "expected", "house", "role", "seed", "heading")
MAX_SECONDS = 1800


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def audit_source(source):
    manifest = read_json(source / "manifest.json")
    execution = read_json(source / "execution.json")
    events = [json.loads(line) for line in (source / "attempts.jsonl").read_text(encoding="utf-8").splitlines()]
    if (manifest.get("format") != dataset.FORMAT or manifest.get("seed") != 20261213
        or manifest.get("status") != "incomplete" or len(manifest["frames"]) != 137
        or sorted(set(range(150)) - {f["index"] for f in manifest["frames"]}) != MISSING
        or len(events) != 367 or sum(e["accepted"] for e in events) != 137
        or Counter(f["split"] for f in manifest["frames"]) != {"train": 97, "validation": 22, "test": 18}
        or Counter(f["expected"] for f in manifest["frames"]) != {"positive": 101, "negative": 36}
        or manifest.get("provenance", {}).get("recovery")):
        raise ValueError("Not the original 137-frame SZ-05B.2 pilot; chained recovery is not authorized")
    capture = manifest["report"]["capture"]
    if (capture.get("failure") or capture.get("cspViolations") or not capture.get("textureAudit", {}).get("complete")
        or capture.get("attempts") != len(events) or execution["report"] != manifest["report"]):
        raise ValueError("Invalid original capture/execution evidence")
    dataset.validate_representative(source, manifest, allow_incomplete=True)
    # Validate the byte annotations, not just the hashes recorded in metadata.
    from validate_dataset import _parse_label
    for frame in manifest["frames"]:
        if read_json(checked_path(source, frame["original"]).with_suffix(".json")) != frame:
            raise ValueError("Original accepted metadata differs from manifest")
        boxes = _parse_label(checked_path(source, frame["annotation"]))
        if len(boxes) != len(frame["labels"]) or any(
            abs(a-b) > 1.1e-6 for box, label in zip(boxes, frame["labels"]) for a, b in zip(box, label["yolo"])):
            raise ValueError("Original annotation differs from manifest")
    slots = []
    for index in MISSING:
        attempts = []
        for event in events:
            if event["index"] == index:
                frame = read_json(checked_path(source, event["original"]).with_suffix(".json"))
                if event["reason"] != dataset.annotation_rejection(frame):
                    raise ValueError("Rejected metadata/reason mismatch")
                attempts.append(frame)
        if [f["attempt"] for f in attempts] != list(range(8)):
            raise ValueError("Expected eight exhausted attempts per missing slot")
        slots.append({"slot": {key: attempts[0][key] for key in IDENTITY}, "rejectedAttempts": attempts})
    dataset.validate_sessions(manifest["frames"] + [{**s["slot"], "attempt": 0} for s in slots], manifest["seed"])
    return manifest, execution, events, slots


def validate_recovery(root, manifest):
    recovery = manifest["provenance"]["recovery"]
    if recovery.get("version") != VERSION or manifest.get("manualReview") not in ("pending", "approved-by-operator"):
        raise ValueError("Invalid recovery provenance/review state")
    source_path = checked_path(root, "source-manifest.json")
    if sha(source_path) != recovery["sourceManifestSha256"]:
        raise ValueError("Source manifest snapshot hash mismatch")
    for path, digest in recovery.get("preservedFiles", {}).items():
        if sha(checked_path(root, path)) != digest:
            raise ValueError("Preserved original/image/annotation metadata hash mismatch")
    original = read_json(source_path)
    expected_preserved = {f[k] for f in original["frames"] for k in ("original", "image", "annotation")}
    expected_preserved.update(str(Path(f["original"]).with_suffix(".json")).replace("\\", "/") for f in original["frames"])
    if set(recovery.get("preservedFiles", {})) != expected_preserved:
        raise ValueError("Incomplete preserved file hash inventory")
    plan_path = checked_path(root, "recovery-plan.json")
    if sha(plan_path) != recovery["planSha256"]:
        raise ValueError("Recovery plan hash mismatch")
    plan = read_json(plan_path)
    if plan["missingSlots"] != MISSING or original["seed"] != manifest["seed"] or len(original["frames"]) != 137:
        raise ValueError("Recovery changed original seed/slots")
    current = {f["index"]: f for f in manifest["frames"]}
    for old in original["frames"]:
        if current.get(old["index"]) != old:
            raise ValueError("Preserved accepted record changed")
        for key, hash_key in (("original", "originalSha256"), ("image", "imageSha256"), ("annotation", "labelSha256")):
            if sha(checked_path(root, old[key])) != old[hash_key]:
                raise ValueError("Preserved accepted file changed")
    slots = {s["slot"]["index"]: s["slot"] for s in plan["slots"]}
    for index, frame in current.items():
        if index in MISSING:
            if any(frame[k] != slots[index][k] for k in IDENTITY):
                raise ValueError("Recovery changed slot identity")
            meta = frame.get("recovery", {})
            pool = meta.get("poolIndex", -1)
            if (meta.get("version") != VERSION or meta.get("round") != 1 or not isinstance(pool, int) or not 0 <= pool < 128
                or meta.get("subSeed") != (frame["seed"] ^ (((pool + 1) * 0x85ebca6b) & 0xffffffff) ^ 0x05b30001)):
                raise ValueError("Invalid deterministic recovery sub-seed")
    capture = manifest["report"]["capture"]
    if (capture.get("cspViolations") or not capture.get("textureAudit", {}).get("complete")
        or capture.get("sourceFilesUnchanged") is not True):
        raise ValueError("Recovery capture/source integrity failure")
    resources = manifest["report"].get("recoveryResources", {})
    events = [json.loads(line) for line in (root / "attempts.jsonl").read_text(encoding="utf-8").splitlines()]
    if (resources.get("cumulativeAttempts") != len(events) or not 0 <= len(events) - 367 <= 208
        or resources.get("newAttempts") != len(events) - 367
        or not 0 <= resources.get("cumulativeSeconds", float('inf')) <= MAX_SECONDS
        or not 0 <= resources.get("cumulativeBytes", float('inf')) <= 2 * 1024 ** 3
        or {e["id"] for e in events if e["accepted"]} != {f["id"] for f in manifest["frames"]}):
        raise ValueError("Invalid cumulative recovery budget/attempt accounting")


class RecoveryWriter(dataset.PilotWriter):
    def __init__(self, root, source, deadline_unix=None):
        source, root = source.resolve(), root.resolve()
        if source == root or source in root.parents or root in source.parents:
            raise ValueError("Recovery output must be separate from original")
        manifest, execution, events, slots = audit_source(source)
        super().__init__(root)
        self.attempt_limit, self.id_prefix, self.defer_completion = 16, "r1-a", True
        self.source = source
        self.slots = {s["slot"]["index"]: s["slot"] for s in slots}
        self.frames = manifest["frames"]
        self.fingerprints = [f["fingerprint"] for f in self.frames]
        self.attempts = events
        self.comparisons = manifest["report"]["duplicateCheck"]["comparisons"]
        self.source_bytes = sum(p.stat().st_size for p in source.rglob("*") if p.is_file())
        self.source_seconds = execution["executionSeconds"]
        # Reserve metadata/report headroom as well as review PNGs. Includes the
        # full preserved source tree AND the new copied output, not just delta PNGs.
        dataset.MAX_DISK = min(dataset.MAX_DISK, 2 * 1024 ** 3 - self.source_bytes - 8 * 1024 ** 2)
        self.deadline = self.started + MAX_SECONDS - self.source_seconds
        if deadline_unix is not None:
            self.deadline = min(self.deadline, time.monotonic() + deadline_unix - time.time())
        self.run_start = self.deadline - (MAX_SECONDS - self.source_seconds)
        self.max_new = min(208, dataset.MAX_ATTEMPTS - len(events))
        preserved = {}
        for frame in self.frames:
            for key, hash_key in (("original", "originalSha256"), ("image", "imageSha256"), ("annotation", "labelSha256")):
                self.check_budget()
                target = checked_path(root, frame[key])
                shutil.copyfile(checked_path(source, frame[key]), target)  # independent bytes, never hardlinks
                if sha(target) != frame[hash_key]:
                    raise ValueError("Copied accepted file hash mismatch")
                preserved[frame[key]] = frame[hash_key]
            metadata = Path(frame["original"]).with_suffix(".json")
            shutil.copyfile(checked_path(source, metadata), checked_path(root, metadata))
            if sha(checked_path(source, metadata)) != sha(checked_path(root, metadata)):
                raise ValueError("Copied original annotation metadata hash mismatch")
            preserved[metadata.as_posix()] = sha(checked_path(root, metadata))
        shutil.copyfile(source / "manifest.json", root / "source-manifest.json")
        shutil.copyfile(source / "attempts.jsonl", root / "attempts.jsonl")
        plan = {"version": VERSION, "missingSlots": MISSING, "slots": slots,
                "budgets": {"cumulativeAttempts": 600, "newAttempts": self.max_new, "perSlot": 16,
                            "geometryPoolPerSlot": 128, "cumulativeSeconds": MAX_SECONDS,
                            "cumulativeBytes": 2 * 1024 ** 3, "sourceBytes": self.source_bytes,
                            "sourceSeconds": self.source_seconds}}
        write_json(root / "recovery-plan.json", plan)
        provenance = read_json(root / "provenance.json")
        provenance["recovery"] = {"version": VERSION, "source": str(source), "missingSlots": MISSING,
            "sourceManifestSha256": sha(root / "source-manifest.json"), "planSha256": sha(root / "recovery-plan.json"),
            "originalProvenance": manifest["provenance"], "budgets": plan["budgets"], "preservedAccepted": 137,
            "preservedFiles": preserved}
        write_json(root / "provenance.json", provenance)
        self.check_budget()

    def check_budget(self):
        if time.monotonic() >= self.deadline or sum(p.stat().st_size for p in self.root.rglob("*") if p.is_file()) > dataset.MAX_DISK - 32 * 1024 ** 2:
            raise ValueError("Cumulative recovery time/disk budget exhausted")

    def candidate(self, frame):
        self.check_budget()
        slot = self.slots.get(frame["index"])
        if not slot or any(frame[k] != slot[k] for k in IDENTITY) or len(self.attempts) - 367 >= self.max_new:
            raise ValueError("Recovery only permits bounded missing-slot candidates with original identity")
        meta = frame.get("recovery", {})
        pool = meta.get("poolIndex", -1)
        if (meta.get("version") != VERSION or meta.get("round") != 1 or not isinstance(pool, int) or not 0 <= pool < 128
            or meta.get("subSeed") != (frame["seed"] ^ (((pool + 1) * 0x85ebca6b) & 0xffffffff) ^ 0x05b30001)):
            raise ValueError("Invalid deterministic recovery candidate")
        return super().candidate(frame)

    def finish(self, capture):
        self.check_budget()
        result = super().finish(capture)  # always incomplete on disk until independent audit passes
        manifest = read_json(self.root / "manifest.json")
        try:
            if capture.get("failure") or capture.get("missedSlots"):
                raise ValueError("Recovery capture incomplete")
            manifest["status"] = "complete"
            manifest["report"]["recoveryResources"] = self.resources()
            from validate_dataset import validate_dataset
            validate_dataset(self.root / "dataset.yaml", manifest_override=manifest)
            self.check_budget()
            manifest["report"]["recoveryResources"] = self.resources()
            write_json(self.root / "manifest.json", manifest)
            result = {"status": "complete", "validator": "passed", "report": manifest["report"]}
        except (ValueError, OSError, KeyError) as error:
            result["validationError"] = str(error)
        return result

    def resources(self):
        return {"newAttempts": len(self.attempts) - 367, "cumulativeAttempts": len(self.attempts),
                "cumulativeSeconds": self.source_seconds + time.monotonic() - self.run_start,
                "cumulativeBytes": self.source_bytes + sum(p.stat().st_size for p in self.root.rglob("*") if p.is_file())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--worker", type=Path)
    parser.add_argument("--deadline-unix", type=float)
    args = parser.parse_args()
    if not args.worker:
        manifest, _, _, slots = audit_source(args.source.resolve())
        print(json.dumps({"acceptedHashesAndAnnotations": len(manifest["frames"]), "missingSlots": MISSING,
                          "slots": [{"slot": s["slot"], "attempts": [{"attempt": f["attempt"], "reason": f["rejection"],
                              "legal": f["legal"], "candidates": f["training"]["candidates"]}
                              for f in s["rejectedAttempts"]]} for s in slots]}, indent=2))
        return
    try:
        writer = RecoveryWriter(args.worker, args.source, args.deadline_unix)
        print(json.dumps({"ready": True}), flush=True)
        for line in sys.stdin:
            try:
                command = json.loads(line)
                result = writer.finish(command["capture"]) if command.get("finish") else writer.candidate(command)
                print(json.dumps(result), flush=True)
            except Exception as error:
                print(json.dumps({"error": str(error)}), flush=True)
    except Exception as error:
        print(json.dumps({"error": str(error)}), flush=True)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
