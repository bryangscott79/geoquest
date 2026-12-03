import os
from pathlib import Path

import fitz
import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("STORAGE_DIR", str(tmp_path))
    from app.main import app

    return TestClient(app)


def make_text_pdf(path: Path, pages: list[str]):
    doc = fitz.open()
    for t in pages:
        p = doc.new_page()
        p.insert_text((72, 72), t, fontsize=11)
    doc.save(path)


def make_image_only_pdf(path: Path, text: str):
    # Render text into a pixmap, then place only the image on a page (no text layer).
    src = fitz.open()
    sp = src.new_page(width=612, height=200)
    sp.insert_text((40, 100), text, fontsize=28)
    pix = sp.get_pixmap(dpi=200)
    doc = fitz.open()
    page = doc.new_page(width=612, height=200)
    page.insert_image(page.rect, pixmap=pix)
    doc.save(path)


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["ok"] is True
    assert isinstance(r.json()["ocr"], bool)


def test_extracts_text_per_page(client, tmp_path):
    f = tmp_path / "plans.pdf"
    make_text_pdf(f, ["Fabric formed concrete revetment shall be used.", "Bid schedule: 48,000 SF", "Riprap Type R-6"])
    r = client.post("/extract", json={"path": str(f), "filename": "plans.pdf"})
    assert r.status_code == 200
    body = r.json()
    assert body["page_count"] == 3
    assert [p["page"] for p in body["pages"]] == [1, 2, 3]
    assert "Fabric formed concrete" in body["pages"][0]["text"]
    assert "48,000" in body["pages"][1]["text"]
    assert all(p["ocr"] is False for p in body["pages"])


def test_relative_path_resolves_under_storage(client, tmp_path):
    (tmp_path / "projects").mkdir()
    f = tmp_path / "projects" / "a.pdf"
    make_text_pdf(f, ["hello world from the storage root"])
    r = client.post("/extract", json={"path": "projects/a.pdf"})
    assert r.status_code == 200
    assert r.json()["page_count"] == 1


def test_image_only_page(client, tmp_path):
    from app.main import ocr_available

    f = tmp_path / "scan.pdf"
    make_image_only_pdf(f, "SCOUR PROTECTION 31000 SF")
    r = client.post("/extract", json={"path": str(f)})
    assert r.status_code == 200
    page = r.json()["pages"][0]
    if ocr_available():
        assert page["ocr"] is True
        assert "SCOUR" in page["text"].upper()
    else:
        assert page["ocr"] is False
        assert page["text"] == ""


def test_rejects_traversal(client, tmp_path):
    outside = tmp_path.parent / "outside.pdf"
    make_text_pdf(outside, ["secret"])
    try:
        r = client.post("/extract", json={"path": "../outside.pdf"})
        assert r.status_code == 403
        r = client.post("/extract", json={"path": str(outside)})
        assert r.status_code == 403
    finally:
        outside.unlink()


def test_rejects_symlink_escape(client, tmp_path):
    outside = tmp_path.parent / "outside2.pdf"
    make_text_pdf(outside, ["secret"])
    link = tmp_path / "link.pdf"
    os.symlink(outside, link)
    try:
        r = client.post("/extract", json={"path": str(link)})
        assert r.status_code == 403
    finally:
        outside.unlink()


def test_missing_file(client):
    r = client.post("/extract", json={"path": "nope.pdf"})
    assert r.status_code == 404
