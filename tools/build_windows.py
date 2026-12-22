"""Builds dist/MarketAnalysis-<version>-windows.zip: a folder that runs without installing Python.

Run on Windows from anywhere:  python tools/build_windows.py

Only files that git tracks go in, so databases, flips and private stash screenshots stay out.
"""

import hashlib
import os
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from marketanalysis import __version__  # noqa: E402

# The official "embeddable" Python. To update: change both, the checksum is in the .spdx.json next to the zip.
PYTHON = "3.14.11"
PYTHON_SHA256 = "52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964"
PYTHON_URL = f"https://www.python.org/ftp/python/{PYTHON}/python-{PYTHON}-embed-amd64.zip"

BUILD, DIST = ROOT / "build", ROOT / "dist"
NAME = "MarketAnalysis"
CSC = Path(os.environ.get("WINDIR", r"C:\Windows")) / r"Microsoft.NET\Framework64\v4.0.30319\csc.exe"
SOURCE_SUFFIXES = {".py", ".json", ".js", ".html", ".css", ".ico", ".png", ".webp", ".gz", ""}  # "": LICENSE


def python_zip() -> Path:
    f = BUILD / PYTHON_URL.rsplit("/", 1)[1]
    if not f.exists():
        print("downloading", PYTHON_URL)
        BUILD.mkdir(exist_ok=True)
        with urllib.request.urlopen(PYTHON_URL, timeout=60) as r:
            f.write_bytes(r.read())
    if hashlib.sha256(f.read_bytes()).hexdigest() != PYTHON_SHA256:
        f.unlink()
        sys.exit("the downloaded Python does not match its checksum; deleted it")
    return f


def tracked() -> list[str]:
    out = subprocess.run(["git", "ls-files", "-z", "marketanalysis"], cwd=ROOT, check=True, capture_output=True)
    return [p for p in out.stdout.decode().split("\0") if p]


def assemble(folder: Path) -> None:
    app = folder / "app"
    with zipfile.ZipFile(python_zip()) as z:
        z.extractall(app / "python")
    # The path file makes this Python ignore any other one on the PC; ".." is where marketanalysis is.
    pth = next((app / "python").glob("python3*._pth"))
    pth.write_text(f"{pth.stem}.zip\n.\n..\n", encoding="ascii")
    for rel in tracked():
        to = app / rel
        to.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / rel, to)
    shutil.copyfile(ROOT / "tools" / "friends-readme.txt", folder / "Read me first.txt")
    subprocess.run([str(CSC), "/nologo", "/target:winexe", "/optimize+", f"/out:{folder / (NAME + '.exe')}",
                    f"/win32icon:{ROOT / 'marketanalysis' / 'static' / 'icon.ico'}",
                    "/r:System.Windows.Forms.dll", str(ROOT / "tools" / "launcher.cs")], check=True)


def check(folder: Path) -> None:
    """Stop if something that should stay on this PC got in."""
    allowed = set(tracked())
    here = {s.encode(enc) for s in (str(ROOT), ROOT.as_posix(), str(Path.home()), Path.home().as_posix())
            for enc in ("utf-8", "utf-16-le")}
    for f in folder.rglob("*"):
        if not f.is_file():
            continue
        rel = f.relative_to(folder).as_posix()
        if rel.startswith("app/marketanalysis/"):
            if rel.removeprefix("app/") not in allowed or f.suffix not in SOURCE_SUFFIXES:
                sys.exit(f"unexpected file: {rel}")
        elif not rel.startswith("app/python/") and rel not in (f"{NAME}.exe", "Read me first.txt"):
            sys.exit(f"unexpected file: {rel}")
        body = f.read_bytes()
        if any(h in body for h in here):
            sys.exit(f"{rel} contains a folder name of this PC")


def main() -> None:
    if os.name != "nt" or not CSC.is_file():
        sys.exit("this needs Windows with .NET Framework 4 (part of Windows 10 and 11)")
    stage = BUILD / "stage"
    if stage.exists():
        shutil.rmtree(stage)
    folder = stage / NAME
    folder.mkdir(parents=True)
    assemble(folder)
    check(folder)
    DIST.mkdir(exist_ok=True)
    out = DIST / f"{NAME}-{__version__}-windows.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in sorted(p for p in folder.rglob("*") if p.is_file()):
            z.write(f, f.relative_to(stage))
    print(f"{out}  ({out.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
