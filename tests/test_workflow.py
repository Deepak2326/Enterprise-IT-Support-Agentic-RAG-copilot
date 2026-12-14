import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from langchain_core.documents import Document
from langchain_groq import ChatGroq
from app.rag import workflow as wf


def completion(content):
    return {"id": "test", "model": "qwen/qwen3.8-27b",
            "choices": [{"index": 0, "finish_reason": "stop",
                         "message": {"role": "assistant", "content": content}}]}


class GroqMigrationTests(unittest.TestCase):
    def run_graph(self, replies, question="How do I connect to VPN?"):
        # Exercise the real ChatGroq adapter and JSON/Pydantic parsing without a key.
        model = ChatGroq(model="qwen/qwen3.8-27b", api_key="test-only",
                         temperature=0, reasoning_format="hidden")
        model.client = Mock()
        model.client.create.side_effect = [completion(reply) for reply in replies]
        retriever = Mock()
        retriever.invoke.return_value = [Document(
            page_content="Use the VPN client with MFA.", metadata={"source": "handbook.md"})]
        web = Mock()
        web.invoke.return_value = {"results": [{"title": "Vendor", "url": "https://example.com",
                                                "content": "Restart the client."}]}
        with patch.object(wf, "_llm", model), patch.object(wf, "get_retriever", return_value=retriever), \
                patch.object(wf, "web_search_tool", return_value=web):
            result = wf.ask(question)
        self.assertEqual(model.client.create.call_count, len(replies))
        first_call = model.client.create.call_args_list[0].kwargs
        self.assertEqual(first_call["response_format"], {"type": "json_object"})
        return result, retriever, web

    def test_direct_branch(self):
        result, retriever, web = self.run_graph(['{"route":"direct"}', "Hello!"], "Hello")
        self.assertEqual(result["answer"], "Hello!")
        self.assertEqual(result["source_used"], "direct")
        retriever.invoke.assert_not_called()
        web.invoke.assert_not_called()

    def test_private_kb_branch(self):
        result, _, web = self.run_graph(['{"route":"kb"}', '{"grade":"good"}', "Use MFA."])
        self.assertEqual(result["source_used"], "private_kb")
        self.assertEqual(result["citations"], [])
        web.invoke.assert_not_called()

    def test_private_answer_after_retry_clears_previous_web_sources(self):
        with patch.object(wf.settings, "max_retries", 1):
            result, _, web = self.run_graph([
                '{"route":"kb"}', '{"grade":"weak"}', '{"grade":"weak"}',
                "VPN connection MFA", '{"grade":"good"}', "Use MFA."])
        web.invoke.assert_called_once()
        self.assertEqual(result["source_used"], "private_kb")
        self.assertEqual(result["citations"], [])

    def test_web_fallback(self):
        result, _, web = self.run_graph([
            '{"route":"kb"}', '{"grade":"weak"}', '{"grade":"good"}', "Restart it."])
        self.assertEqual(result["source_used"], "web_search")
        self.assertEqual(result["citations"][0]["url"], "https://example.com")
        web.invoke.assert_called_once()

    def test_rewrite_and_insufficient_evidence(self):
        with patch.object(wf.settings, "max_retries", 1):
            result, retriever, web = self.run_graph([
                '{"route":"kb"}', '{"grade":"weak"}', '{"grade":"weak"}',
                "VPN connection MFA", '{"grade":"weak"}', '{"grade":"weak"}'])
        self.assertEqual(result["source_used"], "insufficient_evidence")
        self.assertEqual(result["retry_count"], 1)
        self.assertEqual(retriever.invoke.call_count, 2)
        self.assertEqual(web.invoke.call_count, 2)
        retriever.invoke.assert_called_with("VPN connection MFA")

    def test_missing_key_has_actionable_error(self):
        with patch.object(wf, "_llm", None), patch.object(wf.settings, "groq_api_key", ""):
            with self.assertRaisesRegex(RuntimeError, "GROQ_API_KEY"):
                wf.llm()

    def test_factory_uses_configured_groq_model(self):
        settings = SimpleNamespace(groq_api_key="test-only", groq_model="configured-model")
        with patch.object(wf, "_llm", None), patch.object(wf, "settings", settings), \
                patch.object(wf, "ChatGroq") as factory:
            self.assertIs(wf.llm(), wf.llm())
            factory.assert_called_once_with(model="configured-model", temperature=0,
                                            api_key="test-only", reasoning_format="hidden")


if __name__ == "__main__":
    unittest.main()
