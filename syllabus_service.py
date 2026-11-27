
import io
import re
from pypdf import PdfReader


MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
CHUNK_SIZE = 1000
CHUNK_OVERLAP = 150


def extract_pages(file_bytes: bytes, filename: str) -> list[dict]:
    """Extract text from a PDF or plain-text file."""

    if not file_bytes:
        raise ValueError("The uploaded file is empty.")

    if len(file_bytes) > MAX_FILE_SIZE:
        raise ValueError("File size must not exceed 10 MB.")

    extension = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""

    if extension == "pdf":
        try:
            reader = PdfReader(io.BytesIO(file_bytes))
            pages = []

            for page_number, page in enumerate(reader.pages, start=1):
                text = page.extract_text() or ""
                text = re.sub(r"\s+", " ", text).strip()

                if text:
                    pages.append({
                        "page_number": page_number,
                        "text": text
                    })

            if not pages:
                raise ValueError(
                    "No readable text found in the PDF. "
                    "Scanned PDFs are not supported yet."
                )

            return pages

        except ValueError:
            raise
        except Exception as exc:
            raise ValueError(
                "Could not read this PDF. Please check that it is valid."
            ) from exc

    if extension == "txt":
        try:
            text = file_bytes.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise ValueError("The TXT file must use UTF-8 encoding.") from exc

        text = re.sub(r"\s+", " ", text).strip()

        if not text:
            raise ValueError("The text file contains no readable content.")

        return [{"page_number": None, "text": text}]

    raise ValueError("Only PDF and TXT files are supported.")


def split_into_chunks(
    pages: list[dict],
    chunk_size: int = CHUNK_SIZE,
    overlap: int = CHUNK_OVERLAP,
) -> list[dict]:
    """Split extracted text into overlapping chunks."""

    if chunk_size <= 0 or overlap < 0 or overlap >= chunk_size:
        raise ValueError("Invalid chunk size or overlap.")

    chunks = []
    chunk_index = 0

    for page in pages:
        text = page["text"]
        start = 0

        while start < len(text):
            end = min(start + chunk_size, len(text))
            chunk_text = text[start:end].strip()

            if chunk_text:
                chunks.append({
                    "chunk_index": chunk_index,
                    "page_number": page["page_number"],
                    "content": chunk_text,
                })
                chunk_index += 1

            if end >= len(text):
                break

            start = end - overlap

    return chunks
