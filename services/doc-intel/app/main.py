"""Groundwork Doc Intel: PDF -> per-page text, with Tesseract OCR fallback.

Deliberately narrow (see docs/adr/0003-doc-intel-split.md): keyword scanning and LLM
extraction live in the TypeScript services so there is one scoring path and one LLM log.
"""

from __future__ import annotations

import io
import os
import shutil
from pathlib import Path

import fitz  # PyMuPDF
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

MIN_TEXT_CHARS = 20
OCR_DPI = 200

app = FastAPI(title="Groundwork Doc Intel", version="0.1.0")


def storage_root() -> Path:
    return Path(os.environ.get("STORAGE_DIR", "/data/storage")).resolve()


def ocr_available() -> bool:
    return shutil.which(os.environ.get("TESSERACT_CMD", "tesseract")) is not None


def resolve_safe(path: str) -> Path:
    """Only files under STORAGE_DIR may be read. Rejects traversal and symlink escapes."""
    root = storage_root()
    candidate = Path(path)
    if not candidate.is_absolute():
        candidate = root / candidate
    resolved = candidate.resolve()
    if resolved != root and root not in resolved.parents:
        raise HTTPException(status_code=403, detail="Path is outside STORAGE_DIR")
    if not resolved.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return resolved


def ocr_page(page: "fitz.Page") -> str:
    import pytesseract
    from PIL import Image

    cmd = os.environ.get("TESSERACT_CMD")
    if cmd:
        pytesseract.pytesseract.tesseract_cmd = cmd
    pix = page.get_pixmap(dpi=OCR_DPI)
    img = Image.open(io.BytesIO(pix.tobytes("png")))
    return pytesseract.image_to_string(img)


def extract_pages(pdf_path: Path, use_ocr: bool):
    """Yield one page at a time so 400+ page sets never sit fully in memory."""
    with fitz.open(pdf_path) as doc:
        for i in range(doc.page_count):
            page = doc.load_page(i)
            text = page.get_text("text") or ""
            ocr = False
            if len(text.strip()) < MIN_TEXT_CHARS:
                if use_ocr:
                    try:
                        text = ocr_page(page)
                        ocr = True
                    except Exception:  # noqa: BLE001 — a bad page must not fail the set
                        text = ""
                else:
                    text = ""
            yield {"page": i + 1, "text": text, "ocr": ocr}
            del page


class ExtractRequest(BaseModel):
    path: str
    filename: str | None = None


@app.get("/health")
def health():
    return {"ok": True, "ocr": ocr_available()}


@app.post("/extract")
def extract(req: ExtractRequest):
    pdf_path = resolve_safe(req.path)
    use_ocr = ocr_available()
    try:
        pages = list(extract_pages(pdf_path, use_ocr))
    except (fitz.FileDataError, RuntimeError) as e:
        raise HTTPException(status_code=422, detail=f"Unreadable PDF: {e}") from e
    engine = "pymupdf+tesseract" if use_ocr else "pymupdf"
    return {"pages": pages, "page_count": len(pages), "engine": engine}
