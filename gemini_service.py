import os
import time
import logging

from dotenv import load_dotenv
from google import genai
from google.genai import types, errors

load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# --------------------------------------------------
# GEMINI CONFIGURATION
# --------------------------------------------------

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise RuntimeError(
        "GEMINI_API_KEY is missing. Check your root .env file."
    )

client = genai.Client(api_key=api_key)

PRIMARY_MODEL = os.getenv(
    "GEMINI_MODEL",
    "gemini-3.5-flash-lite"
)

FALLBACK_MODEL = os.getenv(
    "GEMINI_FALLBACK_MODEL",
    ""
).strip()

RETRY_DELAYS = [2, 4, 8]


# --------------------------------------------------
# SHARED GEMINI GENERATION FUNCTION
# --------------------------------------------------

def generate_gemini_content(contents, config=None):
    """
    Shared Gemini generation function.

    Features:
    - Retries temporary API errors.
    - Uses exponential backoff.
    - Supports an optional fallback model.
    """

    models_to_try = [PRIMARY_MODEL]

    if FALLBACK_MODEL and FALLBACK_MODEL != PRIMARY_MODEL:
        models_to_try.append(FALLBACK_MODEL)

    last_error = None

    for model in models_to_try:

        for attempt in range(len(RETRY_DELAYS) + 1):

            try:
                print(
                    f"[Gemini] Model: {model} | "
                    f"Attempt: {attempt + 1}"
                )

                response = client.models.generate_content(
                    model=model,
                    contents=contents,
                    config=config,
                )

                if not response.text:
                    raise RuntimeError(
                        f"Gemini returned an empty response from {model}."
                    )

                print(
                    f"[Gemini] Generation successful using {model}"
                )

                return response

            except errors.APIError as error:

                last_error = error
                status_code = getattr(error, "code", None)

                retryable = status_code in {
                    429, 500, 502, 503, 504
                }

                if not retryable:
                    raise

                if attempt < len(RETRY_DELAYS):

                    delay = RETRY_DELAYS[attempt]

                    print(
                        f"[Gemini] HTTP {status_code}. "
                        f"Retrying in {delay} seconds..."
                    )

                    time.sleep(delay)

                else:

                    print(
                        f"[Gemini] All retries failed for {model}."
                    )

    raise RuntimeError(
        "Gemini generation failed for all configured models. "
        f"Last error: {last_error}"
    )


# --------------------------------------------------
# AI DOUBT CLARIFICATION AGENT
# --------------------------------------------------

def ask_gemini(question: str) -> str:

    prompt = f"""
You are the Doubt Clarification Agent in an intelligent
educational learning assistant for college students.

Your responsibilities:
- Explain concepts in simple, clear language.
- Use examples relevant to computer science when appropriate.
- Break difficult concepts into small steps.
- Include code examples when useful.
- End with one short follow-up question to check understanding.
- Be honest when you are uncertain.
- Do not invent textbook citations or claim to have read
  course materials that were not provided.

Student question:
{question}
"""

    start_time = time.perf_counter()

    try:

        response = generate_gemini_content(
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.4,
                max_output_tokens=1200,
            ),
        )

        return response.text.strip()

    finally:

        elapsed = time.perf_counter() - start_time

        print(
            f"[Performance] Gemini API time: {elapsed:.2f} seconds"
        )