import hashlib
import tempfile
import unittest
from pathlib import Path

from docx import Document
from fastapi.testclient import TestClient

from app.main import app
from app.core.config import get_settings
from app.services.ingestion import load_file, chunk_documents


class RuntimeCompatibilityTests(unittest.TestCase):
    def test_homepage_versions_ui_assets_by_content(self):
        with TestClient(app) as client:
            html = client.get("/").text
            for path in ("/static/css/style.css", "/static/js/app.js"):
                with self.subTest(path=path):
                    # Keep the version stable across Windows and Linux checkouts.
                    content = client.get(path).content.replace(b"\r\n", b"\n")
                    version = hashlib.sha256(content).hexdigest()[:12]
                    url = f"{path}?v={version}"
                    self.assertIn(f'"{url}"', html, f"Update the asset URL to {url}")
                    self.assertEqual(client.get(url).status_code, 200)

    def test_homepage_renders_and_assets_load(self):
        with TestClient(app) as client:
            response = client.get("/")
            self.assertEqual(response.status_code, 200)
            self.assertIn(get_settings().app_name, response.text)
            self.assertIn('id="chatForm"', response.text)
            for path in ("/static/css/style.css", "/static/js/app.js", "/api/health"):
                self.assertEqual(client.get(path).status_code, 200)

    def test_docx_loading_preserves_text_and_metadata(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "handbook.docx"
            doc = Document()
            doc.add_paragraph("VPN access requires MFA.")
            doc.add_paragraph("")
            doc.add_paragraph("Use the company client.")
            doc.save(path)
            docs = load_file(path)
            self.assertEqual(docs[0].page_content,
                             "VPN access requires MFA.\nUse the company client.")
            chunks = chunk_documents(docs)
            self.assertEqual(chunks[0].metadata["source"], str(path))
            self.assertEqual(chunks[0].metadata["start_index"], 0)


if __name__ == "__main__":
    unittest.main()
