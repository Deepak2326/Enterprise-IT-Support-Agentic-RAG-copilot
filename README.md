# Enterprise IT Support Agentic RAG Copilot

An end-to-end **Forward Deployed Engineer (FDE) project** that turns a notebook-style Agentic RAG workflow into a deployable internal product using **LangGraph, FastAPI, Pinecone, Groq, Tavily, HTML, CSS, and JavaScript**.

---

## 1. Business Problem

### Customer
**NovaRetail**, a fictional 3,000-employee retail company.

### Problem
The internal IT team maintains many documents: VPN instructions, password rules, MFA policy, software installation rules, laptop troubleshooting guides, and service-desk runbooks.

Employees still create repetitive support tickets because:

- They do not know where the correct document is.
- Traditional keyword search returns too many results.
- A normal chatbot may hallucinate an answer.
- Internal documents can be incomplete or outdated.
- Some questions require current vendor information from the public web.

### Example
An employee asks:

> **“How do I connect to the company VPN from home?”**

The answer exists in the private company KB, so the system should **not search the public internet**.

Another employee asks:

> **“What is the latest Microsoft Teams outage guidance?”**

The internal KB may not contain current outage information. The system should recognize weak private evidence, use an external search, grade that evidence, and answer with an external-source warning.

### Business Goal
Build a secure IT Support Copilot that:

1. Searches trusted private knowledge first.
2. Checks whether retrieved evidence is good enough.
3. Uses web search only when private knowledge is insufficient.
4. Rewrites weak queries and retries.
5. Generates grounded answers.
6. Shows the decision path for transparency and debugging.
7. Lets authorized staff add new company documents.

---

## 2. Why This Is an FDE Project

A Forward Deployed Engineer does more than create an LLM notebook. The FDE must turn the customer's problem into a usable product.

```text
Customer Problem
      ↓
Discovery & Requirements
      ↓
Solution Architecture
      ↓
Data / Knowledge Integration
      ↓
Agentic RAG Development
      ↓
API Development
      ↓
User Interface
      ↓
Security + Audit + Testing
      ↓
Deployment
      ↓
Observe + Improve
```

This repository demonstrates each layer.

---

## 3. Simple Architecture

```text
                   ┌─────────────────────┐
                   │   Employee / User   │
                   └──────────┬──────────┘
                              │
                              ▼
                   ┌─────────────────────┐
                   │ HTML/CSS/JavaScript │
                   │      Web UI         │
                   └──────────┬──────────┘
                              │ POST /api/chat
                              ▼
                   ┌─────────────────────┐
                   │       FastAPI       │
                   └──────────┬──────────┘
                              │
                              ▼
                   ┌─────────────────────┐
                   │     LangGraph       │
                   │ Agentic RAG Control │
                   └──────────┬──────────┘
                              │
               ┌──────────────┴──────────────┐
               │                             │
               ▼                             ▼
       ┌───────────────┐              ┌──────────────┐
       │ Private KB    │              │ Tavily Web   │
       │ Pinecone      │              │ Search       │
       └───────┬───────┘              └──────┬───────┘
               │                             │
               └──────────────┬──────────────┘
                              ▼
                     ┌────────────────┐
                     │ Groq LLM       │
                     │ Grounded Answer│
                     └────────────────┘
```

---

## 4. Agentic RAG Workflow

This follows the same core implementation pattern as the reference notebook.

```text
Question
   ↓
[1] Route Question
   ├── Greeting / simple chat ─────────────→ Direct Answer
   │
   └── IT support question
                ↓
[2] Retrieve from Private Pinecone KB
                ↓
[3] Grade Private Evidence
       ┌────────┴────────┐
       │                 │
     GOOD               WEAK
       │                 │
       ▼                 ▼
Generate from KB    [4] Tavily Web Search
                         ↓
                  [5] Grade Web Evidence
                    ┌────┴─────┐
                    │          │
                  GOOD        WEAK
                    │          │
                    ▼          ▼
              Generate Web  [6] Rewrite Query
                               ↓
                         Retry Private KB
                               ↓
                        Max retry reached?
                               ↓
                    Insufficient Evidence
```

### Why Agentic?

Normal RAG does approximately this:

```text
Question → Retrieve → Generate
```

This project makes decisions:

```text
Question
 → Route
 → Retrieve
 → Evaluate evidence
 → Choose KB or Web
 → Rewrite if needed
 → Retry
 → Generate grounded answer
```

The system therefore controls **what to do next** based on its current state.

---

## 5. Main Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Agent workflow | LangGraph | Stateful routing and conditional decisions |
| LLM | Groq | Routing, grading, rewriting, answer generation |
| Embeddings | HuggingFace `all-MiniLM-L6-v2` | Local 384-dimensional embeddings |
| Vector DB | Pinecone | Private enterprise knowledge base |
| External search | Tavily | Fallback when company KB is insufficient |
| API | FastAPI | Backend and REST endpoints |
| Frontend | HTML/CSS/JavaScript | Employee-facing interface |
| Audit | SQLite | Basic decision-path logging |
| Packaging | Docker | Reproducible deployment |

---

## 6. Project Structure

```text
FDE_Agentic_RAG_IT_Copilot/
│
├── app/
│   ├── api/
│   │   └── routes.py              # Chat, health and ingestion APIs
│   │
│   ├── core/
│   │   ├── config.py              # Environment configuration
│   │   └── logging.py             # Logging configuration
│   │
│   ├── rag/
│   │   ├── state.py               # LangGraph state + structured decisions
│   │   ├── vectorstore.py         # Pinecone + embeddings
│   │   └── workflow.py            # Complete Agentic RAG graph
│   │
│   ├── services/
│   │   ├── audit.py               # SQLite query audit
│   │   └── ingestion.py           # PDF/TXT/MD/DOCX loading + chunking
│   │
│   └── main.py                    # FastAPI application
│
├── data/
│   └── sample_kb/
│       ├── company_it_handbook.md
│       └── service_desk_runbook.md
│
├── static/
│   ├── css/style.css
│   └── js/app.js
│
├── templates/
│   └── index.html
│
├── tests/
│   └── test_ingestion.py
│
├── uploads/
├── .env.example
├── Dockerfile
├── ingest_sample_kb.py
├── requirements.txt
├── run.py
└── README.md
```

---

## 7. Setup

### Render deployment

The root `render.yaml` defines a Python web service. Create a Render Blueprint
from this repository and the branch containing the deployment configuration.
Supply `GROQ_API_KEY`, `TAVILY_API_KEY`, and `PINECONE_API_KEY` through Render's
secret environment fields; never commit `.env`. Render generates a separate
`ADMIN_API_KEY` for uploads. View that secret in your Render environment when
using the upload dialog.

The build installs CPU-only PyTorch and caches the local MiniLM model. Production
starts with `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1` and
checks `/api/health`. The local `python run.py` development command is unchanged.
The existing Pinecone index is reused; do not run ingestion during deployment.

The Blueprint initially selects Free compute. Its 512 MB RAM may be insufficient
for this ML dependency stack; verify a real retrieval/chat request after deploy,
not only the health check. No paid upgrade is automatic. Free services sleep
when idle, and local SQLite audit records and uploaded source files disappear
on restart/redeploy. Pinecone vectors remain remote and are unaffected. Durable
audit/upload storage requires a persistent disk on a paid Render service or a
separately agreed storage migration. Local audit records/uploads are excluded
from Git and are not transferred during deployment.

The existing chat endpoint is public (upload is admin-key protected). Only
deploy a knowledge base intended for the people who can access the site.
See [Render's FastAPI guide](https://render.com/docs/deploy-fastapi) and
[Free instance limitations](https://render.com/docs/free).

The ingestion pipeline uses local Hugging Face embeddings and Pinecone.
`app/rag/workflow.py` uses Groq for LangGraph routing, evidence grading, query
rewriting, and answer generation. Configure both providers below.

### Step 1 ? Use the existing virtual environment

Windows PowerShell (from the repository root):

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

For a fresh checkout only, create the environment with `python -m venv .venv`.
On macOS/Linux, activate it with `source .venv/bin/activate`.

### Step 2 ? Configure environment

For a fresh checkout, copy `.env.example` to `.env`; do not overwrite an existing
`.env` containing credentials. Set:

```env
PINECONE_API_KEY=your_pinecone_api_key_here
PINECONE_INDEX_NAME=fde-it-support-rag-minilm-l6-v2
PINECONE_NAMESPACE=company-it-kb
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
```

Embeddings run locally on CPU, with normalization enabled and 384 dimensions.
The same cached embedding object is used for document ingestion and queries.
The first run downloads public model weights from Hugging Face; subsequent runs
use the local cache. No Hugging Face or OpenAI API key is required.

Preserve any existing `TAVILY_API_KEY`, `ADMIN_API_KEY`, `APP_ENV`, paths, and other
unrelated settings. `.env` is ignored by Git; never commit credentials.

The workflow uses `langchain-groq` / `ChatGroq`. Obtain a free API key from
[Groq Console](https://console.groq.com/keys) and configure it locally in `.env`:

```env
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=qwen/qwen3.8-27b
```

Qwen is an Alibaba model hosted by Groq; no OpenAI API key or credits are used.
The selected model supports JSON object mode, structured output, tool calling,
and a 131,072-token context window. The existing workflow's JSON mode, Pydantic
schemas, prompts, and graph transitions are preserved. Reasoning is hidden from
answer content. Groq currently labels this model **preview**, so availability
may change; `GROQ_MODEL` allows selecting another compatible model.
See the [model documentation](https://console.groq.com/docs/model/qwen/qwen3.8-27b).
The [free tier](https://console.groq.com/docs/rate-limits) has request and token
limits and can still return rate-limit errors. Stay on the Free plan to avoid
usage charges; configuring a model does not enforce billing limits on a paid account.
A missing key produces an explicit `GROQ_API_KEY` configuration error.

### Step 3 ? Configure a separate Pinecone index

The legacy `fde-it-support-rag` index has 1,536 dimensions. Leave it untouched.
The application creates `fde-it-support-rag-minilm-l6-v2` if absent, with:

- Vector type: dense; dimensions: **384**.
- Similarity metric: **cosine** (unchanged).
- Deployment: serverless, AWS, `us-east-1` (unchanged).
- Namespace: `company-it-kb` (unchanged).

If manual setup is needed, open Pinecone Console ? Database ? Indexes ? Create
index. Choose a new name, select your own vectors (not integrated embeddings),
and enter the settings above. Set `PINECONE_INDEX_NAME` to that exact name.
If your plan has reached its index quota, the run will fail; do not delete the
legacy index or upgrade to a paid plan automatically.

Never reuse vectors from another embedding model, even if its dimension is 384.
Use an empty index dedicated to this MiniLM model and re-ingest source documents.
Dimension mismatches raise an actionable error; existing indexes are never deleted.

### Step 4 ? Ingest knowledge and run the workflow

```powershell
python ingest_sample_kb.py
```

This loads the sample documents with the existing chunking and metadata, creates
local embeddings, and stores them in Pinecone. Repeated ingestion adds new
vectors, as before; it is not an idempotent sync.

After setting `GROQ_API_KEY`, exercise the LangGraph workflow:

```powershell
python -c "from app.rag.workflow import ask; print(ask('How do I connect to the company VPN from home?'))"
```

Web fallback also needs the existing `TAVILY_API_KEY`.

Test retrieval after ingestion:

```powershell
python -c "from app.rag.vectorstore import get_retriever; docs = get_retriever().invoke('How do I connect to the company VPN from home?'); print([(d.page_content, d.metadata) for d in docs])"
```

Run migration regression tests:

```powershell
python -m unittest discover -s tests -v
python -m pip check
```

The current server entry point is `python run.py` (port 8080). It requires
`app.main` to expose a FastAPI `app`; at migration verification time that module
was still empty, so server startup could not be validated.

### Dependency compatibility

`langchain-huggingface` and `sentence-transformers` provide local embeddings;
`langchain-groq` replaces the OpenAI chat client.
The pinned `langchain-pinecone==0.2.13` itself requires `langchain-openai`, which
requires the OpenAI SDK. Pip retains these transitive packages for compatibility;
the application does not instantiate an OpenAI client or call its API. Removing
them forcibly would break the installed package dependency requirements.

---

## 8. Classroom Demo Scenarios

### Demo A — Private KB Success

Ask:

> **How do I connect to the company VPN from home?**

Expected path:

```text
Router → KB
Private KB Retrieval
KB Grade → GOOD
Generate from Private KB
```

Teaching point:

> Trusted internal company knowledge is preferred. No public web call is necessary.

---

### Demo B — Company Policy Question

Ask:

> **Can IT support ask me to share my MFA code?**

The internal handbook says employees must never share passwords or MFA codes with support personnel.

Expected path:

```text
Router → KB
Private KB Retrieval
KB Grade → GOOD
Private KB Answer
```

Teaching point:

> RAG allows the model to answer using company-specific information it was never trained on.

---

### Demo C — External / Current Information

Ask:

> **What is the latest Microsoft Teams outage guidance?**

Expected path when internal documents do not answer it:

```text
Router → KB
Private KB Retrieval
KB Grade → WEAK
Tavily Search
Web Grade → GOOD
Web Answer
```

Teaching point:

> Agentic RAG can choose another information source rather than blindly answering from irrelevant vectors.

---

### Demo D — Query Rewrite

Ask a deliberately vague question such as:

> **My work communication app is acting strange after the new update. What should I do?**

If both KB and first external retrieval are weak, the workflow can rewrite the query and retry.

Teaching point:

> Retrieval failure does not immediately mean failure. An agent can improve the search query and try again while using a retry guard to avoid loops.

---

### Demo E — Direct Conversation

Ask:

> **Hello!**

Expected path:

```text
Router → DIRECT
Direct Answer
```

Teaching point:

> Not every message should trigger expensive vector search or web search.

---

## 9. Document Upload Demo

The sidebar contains **Add Company Document**.

Use the `ADMIN_API_KEY` from `.env`.

Upload one of:

- `.pdf`
- `.txt`
- `.md`
- `.docx`

The backend performs:

```text
Upload
  ↓
Validate Type
  ↓
Load Text
  ↓
Recursive Chunking
  ↓
Embeddings
  ↓
Pinecone Indexing
  ↓
Immediately Available for Retrieval
```

This is useful in an FDE demonstration because the customer does not want to edit Python every time a new policy is published.

---

## 10. API Endpoints

### `GET /api/health`

Health check.

### `POST /api/chat`

Request:

```json
{
  "question": "How do I reset my company password?"
}
```

Response contains:

```json
{
  "answer": "...",
  "source_used": "private_kb",
  "trace": [
    "Router → KB",
    "Private KB retrieval → 4 chunks",
    "KB evidence grade → GOOD",
    "Answer generation → PRIVATE KB"
  ],
  "citations": []
}
```

### `POST /api/ingest`

Protected by the `X-Admin-Key` request header.

Uploads a document and adds its chunks to Pinecone.

---

