"""Inventory local originals and make verified WebP derivatives. Never uploads files."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import subprocess
import struct
import unicodedata

from PIL import Image, ImageOps
import pymupdf

FRONTEND = Path(__file__).resolve().parents[1] / "frontend"
MEDIA = {
    ".pdf", ".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".bmp",
    ".gif", ".heic", ".avif", ".mp4", ".mov", ".mkv", ".avi", ".webm",
    ".m4v", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".aac", ".wma",
}


def name_key(name):
    return unicodedata.normalize("NFC", name).casefold()


def inventory(folder, workers):
    def inspect(path):
        size = path.stat().st_size
        with path.open("rb") as stream:
            sha = hashlib.file_digest(stream, "sha256").hexdigest()
        return dict(path=path.relative_to(folder).as_posix(), sha256=sha, bytes=size)

    paths = sorted(p for p in folder.rglob("*") if p.is_file() and not p.is_symlink())
    originals = [p for p in paths if "__MACOSX" not in p.parts
                 and not p.name.startswith(".") and p.suffix.lower() in MEDIA]
    with ThreadPoolExecutor(max_workers=workers) as pool:
        files = list(pool.map(inspect, originals))
    included = set(originals)
    return files, [p.relative_to(folder).as_posix() for p in paths if p not in included]


def matches(record, by_sha, by_name):
    names = {name_key(n) for n in record.get("local_filenames", []) if n}
    if record.get("download_filename"):
        names.add(name_key(record["download_filename"]))
    hashes = [h for h in record.get("local_sha256", []) if h]
    candidates = [
        f for sha in dict.fromkeys(hashes) for f in by_sha.get(sha, [])
    ]
    if candidates:
        selected = min(candidates, key=lambda f: (
            name_key(Path(f["path"]).name) not in names,
            hashes.index(f["sha256"]), f["path"],
        ))
        method = "name_and_sha256" if name_key(Path(selected["path"]).name) in names else "sha256"
        return selected, method
    if any(n in by_name for n in names):
        return None, "hash_mismatch" if hashes else "unverified_name"
    return None, "missing"


def ffmpeg(binary, *args, check=True):
    result = subprocess.run(
        [binary, "-nostdin", "-hide_banner", "-threads", "1",
         "-filter_threads", "1", "-filter_complex_threads", "1",
         *map(str, args)], capture_output=True, timeout=300,
    )
    if check and result.returncode:
        raise ValueError(result.stderr.decode("utf-8", "replace")[-2000:])
    return result


def duration(binary, path):
    result = ffmpeg(binary, "-i", path, check=False)
    match = re.search(rb"Duration: (\d+):(\d+):(\d+(?:\.\d+)?)", result.stderr)
    if not match:
        raise ValueError("FFmpeg could not determine media duration")
    h, m, s = map(float, match.groups())
    return h * 3600 + m * 60 + s


def save_still(im, target):
    im = ImageOps.exif_transpose(im).convert("RGB")
    im.thumbnail((440, 520), Image.Resampling.LANCZOS)
    for quality in (78, 66, 54, 42):
        im.save(target, format="WEBP", quality=quality, method=5)
        if target.stat().st_size <= 20000:
            break


def still_to_loop(path, width, height):
    def chunk(tag, data):
        return tag + struct.pack("<I", len(data)) + data + b"\0" * (len(data) % 2)

    def uint24(value):
        return value.to_bytes(3, "little")

    encoded = path.read_bytes()
    if encoded[12:16] not in {b"VP8 ", b"VP8L"}:
        raise ValueError("Unexpected still WebP format")
    dimensions = uint24(width - 1) + uint24(height - 1)
    frame = b"\0" * 6 + dimensions + uint24(1500) + b"\0" + encoded[12:]
    body = (b"WEBP" + chunk(b"VP8X", b"\x02\0\0\0" + dimensions)
            + chunk(b"ANIM", b"\0" * 6) + chunk(b"ANMF", frame) * 2)
    path.write_bytes(b"RIFF" + struct.pack("<I", len(body)) + body)


def generate(binary, path, kind, dst, hover):
    meta = {"file_size_bytes": path.stat().st_size}
    if kind == "PDF":
        with pymupdf.open(path) as doc:
            page = doc[0]
            scale = min(660 / page.rect.width, 780 / page.rect.height)
            pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False,
                                  colorspace=pymupdf.csRGB)
            save_still(Image.frombytes("RGB", (pix.width, pix.height), pix.samples), dst)
            meta.update(page_count=len(doc),
                        has_embedded_images=any(page.get_images() for page in doc))
    elif kind == "IMG":
        with Image.open(path) as im:
            save_still(im, dst)
    else:
        length = duration(binary, path)
        meta["duration_seconds"] = length
        if kind == "AUD":
            ffmpeg(binary, "-v", "error", "-y", "-i", path, "-filter_complex",
                   "[0:a:0]aformat=channel_layouts=mono,showwavespic=s=440x248:colors=0xc084fc[out]",
                   "-map", "[out]", "-map_metadata", "-1", "-frames:v", "1", dst)
        elif kind == "VID":
            start = min(5, max(0, length - 3), length / 3)
            ffmpeg(binary, "-v", "error", "-y", "-ss", start, "-i", path,
                   "-map", "0:v:0", "-map_metadata", "-1", "-an", "-frames:v", "1",
                   "-vf", "scale=440:400:force_original_aspect_ratio=decrease",
                   "-c:v", "libwebp", "-quality", "72", dst)
            if hover:
                width, height, fps = 240, 136, 8
                filters = (f"fps={fps},scale={width}:{height}:force_original_aspect_ratio=decrease,"
                           f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,"
                           "tpad=stop_mode=clone:stop_duration=3")
                frame_size = width * height * 3
                for position in dict.fromkeys((start, length / 2, max(0, length - 3))):
                    raw = ffmpeg(binary, "-v", "error", "-ss", position, "-i", path, "-map",
                                 "0:v:0", "-an", "-vf", filters, "-frames:v", fps * 3,
                                 "-pix_fmt", "rgb24", "-f", "rawvideo", "-threads", "1", "-").stdout
                    if len(raw) != frame_size * fps * 3:
                        raise ValueError("Could not decode three seconds of preview frames")
                    frames = [Image.frombytes("RGB", (width, height), raw[i:i + frame_size])
                              for i in range(0, len(raw), frame_size)]
                    for quality in (64, 48, 34):
                        frames[0].save(hover, format="WEBP", save_all=True, append_images=frames[1:],
                                       duration=125, quality=quality, method=4, loop=0)
                        if hover.stat().st_size <= 65000:
                            break
                    with Image.open(hover) as encoded:
                        if encoded.is_animated:
                            break
                else:
                    # Preserve a three-second loop even when the source frames are identical.
                    still_to_loop(hover, width, height)
                    meta["hover_static_source"] = True
                meta["hover_padded"] = length < 3
        else:
            raise ValueError(f"Unsupported catalog medium: {kind}")
    return meta


def render(folder, out, record, file, binary, animated):
    sha = file["sha256"]
    kind = record["document_type"]
    stem = f"{sha}-{kind.lower()}"
    dst = out / (stem + ".webp")
    hover = out / (stem + "-hover.webp") if animated and kind == "VID" else None
    meta = generate(binary, folder / file["path"], kind, dst, hover)
    meta["thumbnail_url"] = "/thumbs/" + dst.name
    if hover:
        meta["hover_preview_url"] = "/thumbs/" + hover.name
    return meta


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--hover", action="store_true")
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--inventory-only", action="store_true")
    args = parser.parse_args()
    folder = args.folder.resolve(strict=True)
    output = args.output.resolve()
    if output == folder or folder in output.parents:
        parser.error("Output must be outside the originals folder")
    output.mkdir(parents=True, exist_ok=True)
    records = json.loads((FRONTEND / "app/source_catalog.json").read_bytes())
    files, ignored = inventory(folder, args.workers)
    by_name, by_sha = defaultdict(list), defaultdict(list)
    for f in files:
        by_name[name_key(Path(f["path"]).name)].append(f)
        by_sha[f["sha256"]].append(f)
    rows = []
    for r in records:
        f, status = matches(r, by_sha, by_name)
        rows.append(dict(source_id=r["source_id"], kind=r["document_type"],
                         match=status, file=f))
    matching_hashes = {h for r in records for h in r.get("local_sha256", [])}
    report = dict(files=files, ignored=ignored, records=rows,
                  uncatalogued=[f for f in files if f["sha256"] not in matching_hashes])
    report_path = output / "inventory.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{len(files)} media files; {dict(Counter(r['match'] for r in rows))}", flush=True)
    if args.inventory_only:
        return
    thumbs = output / "thumbs"
    thumbs.mkdir(exist_ok=True)
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        jobs = {}
        for record, row in zip(records, rows, strict=True):
            if row["file"]:
                key = (row["file"]["sha256"], row["kind"])
                if key not in jobs:
                    jobs[key] = pool.submit(render, folder, thumbs, record, row["file"],
                                            args.ffmpeg, args.hover)
        for row in rows:
            if row["file"]:
                try:
                    row["media"] = jobs[row["file"]["sha256"], row["kind"]].result()
                except Exception as exc:
                    row["error"] = str(exc)
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{sum('media' in r for r in rows)} catalog previews; "
          f"{sum('error' in r for r in rows)} errors", flush=True)


if __name__ == "__main__":
    main()
