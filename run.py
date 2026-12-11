from app.services.ingestion import load_file, chunk_documents
from pathlib import Path
from app.rag.vectorstore import add_documents
doc= load_file(Path("C:\Python-ML files\Enterprise-IT-Support-Agentic-RAG-copilot\data\sample_kb\company_it_handbook.md"))
chunks=chunk_documents(doc)
add_documents(chunks)