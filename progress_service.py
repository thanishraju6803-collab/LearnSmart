
from google.genai import types
from gemini_service import client
import time

def generate_progress_recommendations(progress: dict) -> str:
    prompt = f"""
You are the Learning Progress Agent in a college student's
Intelligent Educational Learning Assistant.

Use the following quiz analytics to suggest a practical study plan.

Student analytics:
{progress}

Instructions:
- Identify the strongest and weakest subjects using the provided scores.
- Recommend which subject to practise next and explain why.
- Suggest three specific study actions.
- Suggest a short practice target for the next study session.
- Be encouraging, concise, and specific.
- Do not invent quiz attempts, scores, or topics that are not provided.
- If there is insufficient data, clearly say so.
- Explain that a low score is a signal to practise, not a permanent label.
"""

   
    start_time = time.perf_counter()

    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.3,
                max_output_tokens=1000,
            ),
        )
    finally:
        elapsed = time.perf_counter() - start_time
        print(
            f"[Performance] Progress recommendations API time: "
            f"{elapsed:.2f} seconds"
        )


    if not response.text:
        raise RuntimeError("Gemini returned an empty recommendation.")

    return response.text
