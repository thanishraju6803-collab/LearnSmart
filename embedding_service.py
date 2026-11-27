
from google.genai import types
from gemini_service import client


EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMENSIONS = 768


def generate_embedding(text: str) -> list[float]:
    """Convert text into a 768-dimensional embedding."""

    if not text or not text.strip():
        raise ValueError("Cannot generate an embedding for empty text.")

    response = client.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=text,
        config=types.EmbedContentConfig(
            task_type="RETRIEVAL_DOCUMENT",
            output_dimensionality=EMBEDDING_DIMENSIONS,
        ),
    )

    if not response.embeddings:
        raise RuntimeError("The embedding model returned no embedding.")

    values = response.embeddings[0].values

    if values is None or len(values) != EMBEDDING_DIMENSIONS:
        raise RuntimeError(
            f"Expected {EMBEDDING_DIMENSIONS} dimensions, "
            f"received {len(values) if values is not None else 0}."
        )

    return list(values)







def generate_query_embedding(text: str) -> list[float]:
    """Generate an embedding optimized for searching syllabus content."""

    response = client.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=text,
        config=types.EmbedContentConfig(
            task_type="RETRIEVAL_QUERY",
            output_dimensionality=EMBEDDING_DIMENSIONS,
        ),
    )

    if not response.embeddings or response.embeddings[0].values is None:
        raise RuntimeError("The query embedding could not be generated.")

    values = list(response.embeddings[0].values)

    if len(values) != EMBEDDING_DIMENSIONS:
        raise RuntimeError("The query embedding has an unexpected size.")

    return values
