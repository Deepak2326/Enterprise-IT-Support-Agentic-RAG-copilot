import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.rag import vectorstore as vs


class VectorstoreMigrationTests(unittest.TestCase):
    def setUp(self):
        self.settings = patch.object(vs, "settings", SimpleNamespace(
            embedding_model="sentence-transformers/all-MiniLM-L6-v2",
            pinecone_api_key="test-only", pinecone_index_name="test-minilm",
            pinecone_namespace="company-it-kb", top_k=4,
        ))
        self.settings.start()
        self.addCleanup(self.settings.stop)
        self.embeddings = patch.object(vs, "_embeddings", None)
        self.embeddings.start()
        self.addCleanup(self.embeddings.stop)
        self.store = patch.object(vs, "_vectorstore", None)
        self.store.start()
        self.addCleanup(self.store.stop)

    def test_rejects_old_and_lookalike_models(self):
        self.assertEqual(vs.get_embedding_dimension(), 384)
        for model in ("text-embedding-3-small", "other/all-minilm-l6-v2", "all-minilm-l12-v2"):
            with self.assertRaises(ValueError):
                vs.get_embedding_dimension(model)

    @patch.object(vs, "HuggingFaceEmbeddings")
    def test_embeddings_are_cached_local_cpu_and_normalized(self, factory):
        self.assertIs(vs.get_embeddings(), vs.get_embeddings())
        factory.assert_called_once_with(
            model_name="sentence-transformers/all-MiniLM-L6-v2",
            model_kwargs={"device": "cpu"},
            encode_kwargs={"normalize_embeddings": True},
        )

    @patch.object(vs, "Pinecone")
    def test_incompatible_index_is_never_deleted_or_written(self, factory):
        pc = factory.return_value
        pc.list_indexes.return_value = [{"name": "test-minilm"}]
        for dimension in (1536, None):
            pc.describe_index.return_value = {"dimension": dimension}
            with self.assertRaisesRegex(RuntimeError, "never deleted"):
                vs.ensure_index()
        pc.delete_index.assert_not_called()
        pc.create_index.assert_not_called()
        pc.Index.assert_not_called()

    @patch.object(vs, "Pinecone")
    def test_creates_separate_384_cosine_index(self, factory):
        pc = factory.return_value
        pc.list_indexes.return_value = [{"name": "legacy-index"}]
        pc.describe_index.return_value = SimpleNamespace(status={"ready": True})
        self.assertIs(vs.ensure_index(), pc.Index.return_value)
        args = pc.create_index.call_args.kwargs
        self.assertEqual((args["name"], args["dimension"], args["metric"]),
                         ("test-minilm", 384, "cosine"))
        pc.delete_index.assert_not_called()

    @patch.object(vs, "Pinecone")
    def test_reuses_compatible_index_without_mutating_it(self, factory):
        pc = factory.return_value
        pc.list_indexes.return_value = [{"name": "test-minilm"}]
        pc.describe_index.return_value = SimpleNamespace(dimension=384)
        vs.ensure_index()
        pc.create_index.assert_not_called()
        pc.delete_index.assert_not_called()

    @patch.object(vs, "ensure_index")
    @patch.object(vs, "get_embeddings")
    @patch.object(vs, "PineconeVectorStore")
    def test_ingestion_and_retrieval_share_embeddings_and_namespace(self, store, embeddings, index):
        chunks = [MagicMock()]
        vs.add_documents(chunks)
        vs.get_retriever()
        store.assert_called_once_with(index=index.return_value,
                                      embedding=embeddings.return_value,
                                      namespace="company-it-kb")
        store.return_value.add_documents.assert_called_once_with(chunks)
        store.return_value.as_retriever.assert_called_once_with(search_kwargs={"k": 4})


if __name__ == "__main__":
    unittest.main()
