"""Tests for Tier 1-2 upgrade features: local folder import, endpoint testing, event clearing, report downloads."""

import tempfile
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient

from backend.main import app
from backend.services.demo_seeder import DEMO_SCAN_ID


client = TestClient(app)


def test_settings_test_supports_custom_endpoint_without_api_key():
    """Testing a local Ollama/vLLM endpoint should work without an API key."""
    with patch("backend.api.settings.GemmaProvider.generate", return_value="READY"):
        resp = client.post(
            "/api/settings/test",
            json={
                "api_key": "",
                "model_name": "gemma-4-31b-it",
                "endpoint": "http://localhost:11434/api/generate",
            },
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert "localhost:11434" in data["message"]


def test_import_local_folder_skips_ignored_dirs():
    """Importing a local folder should copy app files while skipping .git and node_modules."""
    with tempfile.TemporaryDirectory() as tmpdir:
        root = Path(tmpdir)
        (root / "app.py").write_text("print('hello')\n", encoding="utf-8")
        (root / ".git").mkdir()
        (root / ".git" / "config").write_text("[core]\n", encoding="utf-8")
        (root / "node_modules").mkdir()
        (root / "node_modules" / "pkg.js").write_text("module.exports = {};\n", encoding="utf-8")

        resp = client.post("/api/projects/import-local", json={"path": str(root), "name": "LocalTestApp"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["name"] == "LocalTestApp"
        assert data["files_imported"] == 1

        # Clean up created project
        del_resp = client.delete(f"/api/projects/{data['id']}")
        assert del_resp.status_code == 200


def test_import_local_folder_missing_path():
    """Missing folder path should return HTTP 400."""
    resp = client.post("/api/projects/import-local", json={"path": "C:/nonexistent/folder/12345"})
    assert resp.status_code == 400


def test_clear_all_runtime_events():
    """POST /api/runtime/events/clear should clear all runtime events."""
    resp = client.post("/api/runtime/events/clear")
    assert resp.status_code == 200
    assert resp.json()["success"] is True


def test_report_export_download_header():
    """Report export with download=true should return Content-Disposition attachment header."""
    client.post("/api/projects/seed-demo")
    resp = client.get(f"/api/reports/scan/{DEMO_SCAN_ID}/export?format=json&download=true")
    assert resp.status_code == 200
    assert "attachment;" in resp.headers.get("content-disposition", "")
