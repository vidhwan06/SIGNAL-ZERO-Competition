"""Disk-backed SZ-05B.2 export/audit helpers. Pillow only; never loads a model."""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import html
import json
import math
from pathlib import Path
import sys
import time

from PIL import Image, ImageChops, ImageDraw, __version__ as pillow_version

FORMAT = "sz05b2-representative-v1"
POLICY = "projected-triangles-amodal-v2"
SPLITS = {"train": 105, "validation": 25, "test": 20}
TRANSFORM = {"originalWidth": 1280, "originalHeight": 720, "inputWidth": 640,
             "inputHeight": 640, "scale": .5, "resizedWidth": 640, "resizedHeight": 360,
             "padLeft": 0, "padTop": 140, "fill": 114, "interpolation": "Pillow-BILINEAR"}
MAX_ATTEMPTS = 600
MAX_DISK = 2 * 1024 ** 3


def sha(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def letterbox(image):
    if image.size != (1280, 720):
        raise ValueError("Expected original 1280x720 capture")
    canvas = Image.new("RGB", (640, 640), (114, 114, 114))
    canvas.paste(image.convert("RGB").resize((640, 360), Image.Resampling.BILINEAR), (0, 140))
    return canvas


def transform_box(box):
    """Normalized source xywh -> normalized production letterbox xywh."""
    return [box["x"], box["y"] * 720 * .5 / 640 + 140 / 640,
            box["width"], box["height"] * 720 * .5 / 640]


def fingerprint(image):
    rgb = image.convert("RGB")
    small = list(rgb.convert("L").resize((32, 18), Image.Resampling.BILINEAR).getdata())
    pixels = list(rgb.convert("L").resize((9, 8), Image.Resampling.BILINEAR).getdata())
    bits = sum((int(pixels[y * 9 + x] > pixels[y * 9 + x + 1]) << (y * 8 + x)) for y in range(8) for x in range(8))
    return {"rgbSha256": hashlib.sha256(rgb.tobytes()).hexdigest(), "dhash": f"{bits:016x}", "luma": small}


def duplicate_kind(a, b):
    if a["rgbSha256"] == b["rgbSha256"]:
        return "exact-rgb"
    distance = (int(a["dhash"], 16) ^ int(b["dhash"], 16)).bit_count()
    mae = sum(abs(x - y) for x, y in zip(a["luma"], b["luma"])) / 576
    return "near-dhash-mae" if distance <= 6 and mae <= 8 else None


def annotation_rejection(frame):
    annotations = frame["training"]
    if annotations.get("policy") != POLICY:
        return "annotation-policy"
    if annotations.get("status") == "ambiguous" or annotations.get("candidates"):
        return "ambiguous"
    labels = annotations.get("labels", [])
    if annotations.get("status") != frame["expected"] or bool(labels) != (frame["expected"] == "positive"):
        return "composition-status"
    if frame["expected"] == "positive" and not any(b["buildingIndex"] == frame["house"] for b in labels):
        return "target-house"
    if frame["role"] == "clipped" and not any(b["box"]["clipped"] for b in labels):
        return "clipping-not-observed"
    if frame["role"] == "occlusion" and not any(b["visibleSamples"] > 0 and b["occludedSamples"] > 0 for b in labels):
        return "external-occlusion-not-observed"
    if not frame.get("legal"):
        return "illegal-camera"
    if frame.get("glErrors") or frame.get("assetFallbacks"):
        return "renderer-or-assets"
    for label in labels:
        if (label["buildingIndex"] not in (0, 1, 2) or any(not isinstance(label[k], int) for k in ("visibleSamples", "totalSamples", "occludedSamples"))
            or not 0 <= label["visibleSamples"] <= label["totalSamples"] <= 144
            or label["occludedSamples"] != label["totalSamples"] - label["visibleSamples"]
            or not math.isfinite(label["meanTransmission"]) or not 0 <= label["meanTransmission"] <= 1):
            return "invalid-visibility-statistics"
        box = label["box"]
        values = [box[k] for k in ("x", "y", "width", "height")]
        if not all(math.isfinite(v) for v in values) or not (0 < box["width"] <= 1 and 0 < box["height"] <= 1) or any(
            lo < -1e-6 or hi > 1+1e-6 for lo, hi in ((box["x"]-box["width"]/2, box["x"]+box["width"]/2), (box["y"]-box["height"]/2, box["y"]+box["height"]/2))):
            return "invalid-source-box"
        if (min(box["width"]*640, box["height"]*360) < 8 or label["visibleSamples"] < 4 or label["totalSamples"] < 4
            or label["visibleSamples"]/label["totalSamples"] < .25 or label["meanTransmission"] < .35):
            return "annotation-threshold"
    if len({label["buildingIndex"] for label in labels}) != len(labels):
        return "duplicate-owner-label"
    return None


def coverage(frames):
    houses = Counter()
    sizes = Counter({"near": 0, "medium": 0, "distant": 0})
    clipped = occluded = multiple = chase = 0
    negative_roles = Counter()
    for f in frames:
        labels = f["training"]["labels"]
        multiple += len(labels) > 1
        chase += f["role"] == "chase"
        if not labels:
            negative_roles[f["role"]] += 1
        for label in labels:
            houses[str(label["buildingIndex"])] += 1
            short = min(label["box"]["width"] * 640, label["box"]["height"] * 360)
            sizes["near" if short >= 40 else "medium" if short >= 16 else "distant"] += 1
            clipped += bool(label["box"]["clipped"])
            occluded += label["visibleSamples"] > 0 and label["occludedSamples"] > 0
    gates = {"houses": all(houses[str(i)] >= 15 for i in range(3)), "sizes": all(sizes.values()),
             "clipped": clipped > 0, "externalOcclusion": occluded > 0, "multiple": multiple > 0,
             "chase": chase > 0, "hardNegativeCategories": all(negative_roles[r] > 0 for r in
                ("roads", "rocks", "riverbanks", "woodland", "roof-like-vegetation"))}
    return {"perHouseBoxes": dict(houses), "objectShortSide640": dict(sizes), "clippedObjects": clipped,
            "partiallyExternallyOccludedObjects": occluded, "multipleBuildingFrames": multiple,
            "chaseFrames": chase, "negativeRequestedCategories": dict(negative_roles), "gates": gates}


def validate_sessions(frames, seed, allow_incomplete=False):
    if not allow_incomplete and (len(frames) != 150 or {f["index"] for f in frames} != set(range(150))):
        raise ValueError("Expected 150 unique bounded capture slots")
    roles = ["near", "medium", "distant", "clipped", "occlusion", "chase"]
    negatives = ["roads", "rocks", "riverbanks", "woodland", "roof-like-vegetation"]
    for f in frames:
        group, step = f["index"] % 30, f["index"] // 30
        split = ("train" if group < 15 else "validation" if group < 19 else "test") if group < 22 else ("train" if group < 28 else "validation" if group == 28 else "test")
        role = roles[(step+group) % 6] if group < 22 else negatives[(step+group) % 5]
        if (f["session"] != f"{FORMAT}-{seed}-route-{group:02d}" or f["split"] != split or f["sceneGroup"] != group
            or f["house"] != group % 3 or f["role"] != role or f["expected"] != ("positive" if group < 22 else "negative")
            or not isinstance(f["attempt"], int) or not 0 <= f["attempt"] < (16 if f.get("recovery") else 8)):
            raise ValueError("Frame does not match versioned complete-session capture plan")


def checked_path(root, relative):
    path = (root / relative).resolve()
    if not path.is_relative_to(root.resolve()):
        raise ValueError("Dataset path escapes root")
    return path


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def make_review(root, manifest):
    sections = []
    records = [("Accepted — proposed, NOT manually approved", f) for f in manifest["frames"]]
    records += [("Quarantine — ambiguous, excluded", f) for f in manifest["quarantine"]]
    for heading, f in records:
        if sum(p.stat().st_size for p in root.rglob("*") if p.is_file()) > MAX_DISK - 16 * 1024 ** 2:
            raise ValueError("Review export disk bound exceeded")
        original = f["original"]
        overlay = f"review/{f['id']}.png"
        with Image.open(root / original) as opened:
            image = opened.convert("RGB")
        draw = ImageDraw.Draw(image)
        for label in f["training"]["labels"] + f["training"]["candidates"]:
            box = label.get("box")
            if not box:
                continue
            x, y, w, h = box["x"] * 1280, box["y"] * 720, box["width"] * 1280, box["height"] * 720
            color = "orange" if "reason" in label else "lime"
            draw.rectangle((x-w/2, y-h/2, x+w/2, y+h/2), outline=color, width=3)
            draw.text((max(0, x-w/2), max(0, y-h/2-12)), str(label.get("reason", label["buildingIndex"])), fill=color)
        image.save(root / overlay)
        preview = f.get("image", f"review/{f['id']}-model.png")
        if "image" not in f:
            with Image.open(root / original) as opened:
                letterbox(opened).save(root / preview)
        sections.append(f'<section data-kind="{"quarantine" if "image" not in f else "accepted"}"><h2>{heading}: {html.escape(f["id"])}</h2>'
                        f'<a href="{original}"><img loading="lazy" src="{original}" alt="Original"></a>'
                        f'<a href="{overlay}"><img loading="lazy" src="{overlay}" alt="Annotation overlay"></a>'
                        f'<a href="{preview}"><img loading="lazy" src="{preview}" alt="Model space"></a>'
                        f'<details><summary>Frame metadata</summary><pre>{html.escape(json.dumps(f, indent=2))}</pre></details></section>')
    (root / "index.html").write_text('<!doctype html><meta charset="utf-8"><title>SZ-05B.2 review</title>'
        '<style>body{background:#171b1d;color:white;font:15px sans-serif}img{max-width:32%;vertical-align:top}section{border-top:1px solid #777;padding:12px}pre{white-space:pre-wrap}</style>'
        '<h1>150-frame pilot technical review</h1><p>Manual approval: PENDING. Green: proposed amodal label; orange: ambiguous. '
        'Verify hard-negative semantics, contrast, occlusion and every label. No approval is written by this page.</p>'
        '<button onclick="filter(\'accepted\')">Accepted</button><button onclick="filter(\'quarantine\')">Quarantine</button>'
        '<button onclick="filter(\'all\')">All</button>' + ''.join(sections) +
        '<script>function filter(k){document.querySelectorAll("section").forEach(s=>s.hidden=k!=="all"&&s.dataset.kind!==k)}</script>', encoding="utf-8")


class PilotWriter:
    def __init__(self, root):
        self.root = root.resolve()
        self.started = time.monotonic()
        self.frames, self.quarantine, self.attempts = [], [], []
        self.fingerprints = []
        self.comparisons = 0
        self.attempt_limit, self.id_prefix = 8, "a"
        self.defer_completion = False
        for split in SPLITS:
            for folder in ("images", "labels", "originals"):
                (root / folder / split).mkdir(parents=True, exist_ok=True)
        for folder in ("quarantine", "rejected", "review"):
            (root / folder).mkdir(exist_ok=True)

    def candidate(self, frame):
        if len(self.attempts) >= MAX_ATTEMPTS or sum(p.stat().st_size for p in self.root.rglob("*") if p.is_file()) > MAX_DISK:
            raise ValueError("Global attempts/disk bound exceeded")
        if frame["split"] not in SPLITS or not (0 <= frame["index"] < 150 and 0 <= frame["attempt"] < self.attempt_limit):
            raise ValueError("Invalid bounded candidate")
        ident = f"f{frame['index']:03d}-{self.id_prefix}{frame['attempt']}"
        if any(a["id"] == ident for a in self.attempts) or any(f["index"] == frame["index"] for f in self.frames):
            raise ValueError("Repeated candidate or completed slot")
        source = self.root / "incoming.png"
        with Image.open(source) as image:
            image.load()
            if image.format != "PNG" or image.size != (1280, 720) or image.mode not in ("RGB", "RGBA"):
                raise ValueError("Invalid original PNG")
            fp = fingerprint(image)
            model = letterbox(image)
            model_rgb_hash = hashlib.sha256(model.tobytes()).hexdigest()
        reason = annotation_rejection(frame)
        duplicate = None
        if reason is None:
            for previous, old in zip(self.frames, self.fingerprints):
                self.comparisons += 1
                kind = duplicate_kind(fp, old) or ("exact-model-rgb" if model_rgb_hash == previous["modelRgbSha256"] else None)
                if kind:
                    reason, duplicate = kind, previous["id"]
                    break
        frame = {**frame, "id": ident, "annotationPolicy": POLICY, "annotationStatus": frame["training"]["status"],
                 "originalResolution": {"width": 1280, "height": 720}, "resolution": {"width": 640, "height": 640},
                 "letterbox": TRANSFORM, "fingerprint": fp, "rejection": reason, "duplicateOf": duplicate,
                 "manualReview": "pending", "pillowVersion": pillow_version, "modelRgbSha256": model_rgb_hash}
        accepted = reason is None
        original = f"originals/{frame['split']}/{ident}.png" if accepted else f"{'quarantine' if reason == 'ambiguous' else 'rejected'}/{ident}.png"
        source.rename(self.root / original)
        frame["original"] = original
        frame["originalSha256"] = sha(self.root / original)
        if accepted:
            frame["image"] = f"images/{frame['split']}/{ident}.png"
            frame["annotation"] = f"labels/{frame['split']}/{ident}.txt"
            labels = [{**label, "yolo": transform_box(label["box"])} for label in frame["training"]["labels"]]
            frame["labels"] = labels
            frame["visibleBuildingCount"] = len(labels)
            model.save(self.root / frame["image"])
            text = "\n".join("0 " + " ".join(f"{v:.8f}" for v in label["yolo"]) for label in labels)
            (self.root / frame["annotation"]).write_text(text, encoding="utf-8")
            frame["imageSha256"], frame["labelSha256"] = sha(self.root / frame["image"]), sha(self.root / frame["annotation"])
            self.frames.append(frame)
            self.fingerprints.append(fp)
        elif reason == "ambiguous":
            self.quarantine.append(frame)
        write_json(self.root / original.replace(".png", ".json"), frame)
        event = {"id": ident, "index": frame["index"], "session": frame["session"], "split": frame["split"],
                 "accepted": accepted, "reason": reason, "original": original, "duplicateOf": duplicate}
        self.attempts.append(event)
        with (self.root / "attempts.jsonl").open("a", encoding="utf-8") as stream:
            stream.write(json.dumps(event) + "\n")
        return {"accepted": accepted, "reason": reason, "id": ident}

    def finish(self, capture):
        provenance = json.loads((self.root / "provenance.json").read_text(encoding="utf-8"))
        counts = Counter(f["split"] for f in self.frames)
        positives = sum(bool(f["labels"]) for f in self.frames)
        cov = coverage(self.frames)
        complete = (not self.defer_completion and dict(counts) == SPLITS and positives == 110 and len(self.frames) - positives == 40
                    and all(cov["gates"].values()) and not capture.get("glErrors")
                    and not capture.get("assetFallbacks") and capture.get("boundsUnchanged") is True
                    and capture.get("protectedFilesUnchanged") is True and not capture.get("failure"))
        manifest = {"format": FORMAT, "status": "complete" if complete else "incomplete", "manualReview": "pending",
                    "classNames": ["building"], "requestedImageCount": 150, "completedImageCount": len(self.frames),
                    "resolution": {"width": 640, "height": 640}, "seed": provenance["seed"], "provenance": provenance,
                    "annotationPolicy": POLICY, "splitPolicy": "complete routes 105/25/20; no diagnostic poses",
                    "frames": self.frames, "quarantine": self.quarantine,
                    "report": {"accepted": len(self.frames), "rejected": len(self.attempts) - len(self.frames),
                               "quarantined": len(self.quarantine), "positive": positives, "negative": len(self.frames) - positives,
                               "splitCounts": dict(counts), "coverage": cov,
                               "rejectionReasons": dict(Counter(a["reason"] for a in self.attempts if not a["accepted"])),
                               "duplicateCheck": {"comparisons": self.comparisons, "acceptedPairs": len(self.frames) * (len(self.frames)-1)//2,
                                                  "exactCrossSplitPairs": 0, "nearAcceptedPairs": 0,
                                                  "policy": "all accepted pairs: exact original/model RGB; dHash Hamming<=6 AND 32x18 luma MAE<=8"},
                               "generationSeconds": time.monotonic() - self.started, "capture": capture}}
        (self.root / "dataset.yaml").write_text("path: .\ntrain: images/train\nval: images/validation\ntest: images/test\nnames:\n  0: building\n", encoding="utf-8")
        (self.root / "classes.txt").write_text("building\n", encoding="utf-8")
        make_review(self.root, manifest)
        manifest["report"]["storageBytesBeforeManifest"] = sum(p.stat().st_size for p in self.root.rglob("*") if p.is_file())
        manifest["report"]["generationSeconds"] = time.monotonic() - self.started
        write_json(self.root / "manifest.json", manifest)
        return {"status": manifest["status"], "report": manifest["report"]}


def validate_representative(root, manifest, allow_incomplete=False):
    """Additional strict checks after the shared YOLO filesystem/label audit."""
    if manifest.get("manualReview") != "pending" and manifest.get("manualReview") != "approved-by-operator":
        raise ValueError("Missing explicit manual review state")
    if manifest.get("annotationPolicy") != POLICY:
        raise ValueError("Wrong annotation policy")
    if not manifest.get("provenance", {}).get("gitCheckpoint") or not manifest["provenance"].get("assets"):
        raise ValueError("Missing checkpoint/asset provenance")
    capture = manifest.get("report", {}).get("capture", {})
    if capture.get("glErrors") or capture.get("assetFallbacks") or capture.get("boundsUnchanged") is not True or capture.get("protectedFilesUnchanged") is not True:
        raise ValueError("Renderer, asset fallback or protected scene integrity failure")
    seen, sessions, slots = [], {}, set()
    for frame in manifest["frames"]:
        if annotation_rejection(frame) or frame.get("annotationStatus") == "ambiguous":
            raise ValueError("Ambiguous/ineligible frame in accepted split")
        if frame["index"] in slots:
            raise ValueError("Repeated capture slot")
        slots.add(frame["index"])
        if frame.get("letterbox") != TRANSFORM or frame.get("originalResolution") != {"width": 1280, "height": 720}:
            raise ValueError("Invalid letterbox dimensions/parameters")
        previous = sessions.setdefault(frame["session"], frame["split"])
        if previous != frame["split"]:
            raise ValueError("Session crosses splits")
        for key, hash_key in (("original", "originalSha256"), ("image", "imageSha256"), ("annotation", "labelSha256")):
            if sha(checked_path(root, frame[key])) != frame[hash_key]:
                raise ValueError(f"Hash mismatch: {frame[key]}")
        with Image.open(checked_path(root, frame["original"])) as source:
            expected = letterbox(source)
            fp = fingerprint(source)
        with Image.open(root / frame["image"]) as model:
            if model.mode != "RGB" or ImageChops.difference(expected, model).getbbox():
                raise ValueError("Model image is not the production-compatible letterbox")
            if hashlib.sha256(model.tobytes()).hexdigest() != frame["modelRgbSha256"]:
                raise ValueError("Model pixel hash mismatch")
        if fp != frame["fingerprint"]:
            raise ValueError("Fingerprint mismatch")
        for old, old_frame in seen:
            if (duplicate_kind(fp, old) or frame["imageSha256"] == old_frame["imageSha256"] or frame["originalSha256"] == old_frame["originalSha256"]
                or frame["modelRgbSha256"] == old_frame["modelRgbSha256"]):
                raise ValueError("Exact/near duplicate accepted images (including cross-split)")
        seen.append((fp, frame))
        if len(frame["labels"]) != len(frame["training"]["labels"]):
            raise ValueError("Source/model label count mismatch")
        for source_label, model_label in zip(frame["training"]["labels"], frame["labels"]):
            box = source_label["box"]
            values = [box[k] for k in ("x", "y", "width", "height")]
            if not all(math.isfinite(v) for v in values) or not (0 < box["width"] <= 1 and 0 < box["height"] <= 1) or any(
                lo < -1e-6 or hi > 1+1e-6 for lo, hi in ((box["x"]-box["width"]/2, box["x"]+box["width"]/2), (box["y"]-box["height"]/2, box["y"]+box["height"]/2))):
                raise ValueError("Invalid source normalized box")
            if any(abs(a-b) > 1e-8 for a, b in zip(transform_box(box), model_label["yolo"])):
                raise ValueError("Incorrect letterbox label transformation")
            if min(box["width"]*640, box["height"]*360) < 8 or source_label["visibleSamples"] < 4 or source_label["totalSamples"] < 4 or source_label["visibleSamples"]/source_label["totalSamples"] < .25 or source_label["meanTransmission"] < .35:
                raise ValueError("Accepted annotation threshold failure")
    if manifest.get("provenance", {}).get("recovery"):
        from recover_representative import validate_recovery
        validate_recovery(root, manifest)
    elif any(f.get("recovery") for f in manifest["frames"]):
        raise ValueError("Recovery frames require source provenance")
    if not allow_incomplete and Counter(f["expected"] for f in manifest["frames"]) != {"positive": 110, "negative": 40}:
        raise ValueError("Expected 110 positives and 40 genuine negatives")
    validate_sessions(manifest["frames"], manifest["seed"], allow_incomplete)
    if not allow_incomplete and (len(sessions) != 30 or any(sum(f["session"] == s for f in manifest["frames"]) != 5 for s in sessions)):
        raise ValueError("Expected 30 complete five-frame sessions")
    cov = coverage(manifest["frames"])
    if not all(cov["gates"].values()):
        raise ValueError(f"Coverage failed: {cov}")
    if cov != manifest["report"].get("coverage") or (not allow_incomplete and (manifest["report"].get("accepted") != 150 or manifest["report"].get("positive") != 110 or manifest["report"].get("negative") != 40)):
        raise ValueError("Reported counts/coverage do not match independent audit")
    for folder, key in (("images", "image"), ("labels", "annotation")):
        actual = {p.relative_to(root).as_posix() for p in (root / folder).rglob("*") if p.is_file()}
        if actual != {f[key] for f in manifest["frames"]}:
            raise ValueError("Unexpected accepted image/label files")
    if list((root / "quarantine").rglob("*.txt")):
        raise ValueError("Quarantine cannot contain YOLO labels")
    for f in manifest.get("quarantine", []):
        if f.get("rejection") != "ambiguous" or not f["original"].startswith("quarantine/") or f.get("image") or f.get("annotation"):
            raise ValueError("Quarantine must be separate and label-free")
        if sha(checked_path(root, f["original"])) != f["originalSha256"]:
            raise ValueError("Quarantine integrity mismatch")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--worker", type=Path, required=True)
    args = parser.parse_args()
    writer = PilotWriter(args.worker)
    for line in sys.stdin:
        try:
            command = json.loads(line)
            result = writer.finish(command["capture"]) if command.get("finish") else writer.candidate(command)
            print(json.dumps(result), flush=True)
        except Exception as error:
            print(json.dumps({"error": str(error)}), flush=True)


if __name__ == "__main__":
    main()
