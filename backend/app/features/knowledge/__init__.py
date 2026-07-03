"""Knowledge feature slice — per-agent reference documents for RAG.

A user uploads booking-domain documents (.txt/.md/.pdf) for an agent (today
only the `receptionist`). The service extracts text, chunks it, embeds the
chunks with OpenAI's `text-embedding-3-small`, and stores the vectors as
JSONB. The agent's `gja_search_knowledge` tool embeds the caller's question
and retrieves the top-k chunks by cosine similarity, so the LLM can answer
from the uploaded material during a voice call.
"""
