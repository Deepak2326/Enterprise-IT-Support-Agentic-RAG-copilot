# IT Support Copilot UI review

Branch `feature/enterprise-ui-redesign` starts from `deploy/render-copilot` at `e3c7c41`. The FastAPI routes, agent, prompts, vector store, audit code, configuration, Python requirements, tests and deployment files are unchanged.

## Screenshots

| View | Original | Redesign |
| --- | --- | --- |
| Desktop · 1440 × 900 | [Before](before-desktop.png) | [After](after-desktop.png) |
| Mobile · 390 × 844 | [Before](before-mobile.png) | [After](after-mobile.png) |

- [Pending request](thinking.png) · [Private answer](answer.png) · [Web warning and sources](sources.png) · [Insufficient evidence](insufficient.png)
- [Mobile sidebar](drawer.png) · [Desktop upload](upload.png) · [Mobile upload](mobile-upload.png) · [Upload confirmation](upload-success.png)

## Baseline and changes

The original Jinja page used a three-column layout, an example-question row, plain text answers and a visible workflow trace. The mobile layout hid the sidebar and its upload action. Both versions keep messages in the current page and submit each question independently.

| File | Change |
| --- | --- |
| `templates/index.html` | Replaces the workflow and trace panels with a collapsible sidebar, welcome cards, conversation log, composer, native upload dialog and inline SVG icons. |
| `static/css/style.css` | Adds the responsive dark theme, visible keyboard focus, scrollable tables and code, reduced-motion support and CSS lattice loader. |
| `static/js/app.js` | Connects health, chat and ingestion to the existing endpoints. Handles keyboard input, cancellation, Markdown, safe links, citations, copying and upload feedback. |
| `static/copilot.svg` | Provides the product mark, favicon and assistant icon. |
| `static/vendor/` | Includes Marked 18.4.2 (`marked.umd.js`), DOMPurify 3.5.1 (`purify.min.js`), Inter Latin variable from Fontsource 5.3.2 (`inter-latin.woff2`) and each license. |
| `docs/ui-redesign/` | Contains this review and Chrome screenshots. |

All browser assets are local. The animated grid uses CSS inspired by the [React Bits Lattice Loader](https://www.reactbits.dev/micro/lattice-loader). Running the application requires no Node build, React runtime or CDN.

## Request behavior

- The status badge reads `GET /api/health` on load and when returning to the tab. It reports FastAPI availability only.
- `POST /api/chat` still receives `{"question":"..."}`. The page uses `answer`, `source_used` and `citations`. The API still returns `trace` and `rewritten_query`. Private answers omit document paths. External answers keep the original response and add a warning.
- **New chat** clears the page and aborts the browser request. The chat timeout is three minutes. Cancelling in the browser cannot guarantee cancellation of server work already in progress.
- `POST /api/ingest` still receives multipart field `file` and header `X-Admin-Key`. The form clears the key on completion or dismissal. The app does not store it in browser storage.

## Verification

| Check | Observed result |
| --- | --- |
| Existing suite | 15 of 15 passed before and after. |
| Startup and assets | The existing virtual environment ran `python run.py`. Homepage, health and local assets loaded. |
| Live Chrome chat | Greeting returned a direct answer. VPN suggestion returned company knowledge. Teams diagnostics returned five linked web citations and a warning. |
| Retry and auditing | A fictional project question returned the insufficient-evidence message. SQLite showed one rewrite, two private retrievals and two web searches. All four live routes logged traces. |
| Ingestion | Missing or invalid keys returned 401. An authorized unsupported extension returned 400. Chrome uploaded Markdown with the configured key, cleared the input and showed success. Retrieval found the new content in an isolated Pinecone namespace. The test vectors were removed. |
| Retrieval through chat | The isolated document supplied a unique value in a private answer and the audit trace matched the response. One repeat chat request returned HTTP 500. A clean rerun passed. The cause was not established. |
| Responsive checks | Chrome viewports from 320 × 568 to 1440 × 900, including tablet and landscape. Rechecked the smallest layout after fixing placeholder clipping. |
| Browser interactions | Checked sidebar and shortcuts, all four suggestions, multiline input, duplicate prevention, New chat, drag and drop, file selection for all four extensions, dialog controls, and reduced motion. |
| Controlled browser fixtures | Tested unsafe markup and links, tables, long code, copy payload, malformed JSON, HTTP 500, cancellation and a shortened timeout. The live pending indicator cleared after success. Controlled failures also cleared it. |
| Console | No unexpected JavaScript errors in the final Chrome checks. Negative HTTP tests produced their expected failed requests. |

Chrome used emulated viewport sizes on Windows. Physical devices, Safari and Firefox were not tested. The end-to-end upload used Markdown. The existing DOCX loader test passed. The browser checks used temporary Playwright tooling outside the project. Live local questions remain in the existing SQLite audit log.

## Run locally

From the project root in PowerShell, with the existing configuration, run

```powershell
.\.venv\Scripts\Activate.ps1
python run.py
```

Open [IT Support Copilot](http://127.0.0.1:8080/). Run the existing tests with `python -m unittest discover -s tests -v`.
