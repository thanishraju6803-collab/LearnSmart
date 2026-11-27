import time
from google.genai import types
from gemini_service import client
from google.genai import types
from gemini_service import client


def generate_topic_recommendations(topic_summary: list[dict]) -> str:
    prompt = f"""
You are the Topic Recommendation Agent in a college learning assistant.

Use only the supplied quiz evidence to recommend topics for revision.

Saved topic performance:
{topic_summary}

Instructions:
1. Prioritize topics with repeated incorrect answers.
2. Consider the number of attempts and incorrect answers.
3. Recommend up to three topics, ordered by practice priority.
4. For each topic, explain the evidence for the recommendation.
5. Give one concrete study action and one practice activity.
6. If the data is limited, clearly say so.
7. Do not invent quiz scores, topics, or question details.
8. Do not describe a student's current performance as a permanent ability.
9. Use simple, encouraging language suitable for college students.

Format the response with headings:
- Topics to Practise Next
- Why These Topics?
- Suggested Practice Plan
"""

    
    start_time = time.perf_counter()

    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.3,
                max_output_tokens=1200,
            ),
        )
    finally:
        elapsed = time.perf_counter() - start_time
        print(
            f"[Performance] Topic recommendations API time: "
            f"{elapsed:.2f} seconds"
        )

    if not response.text:
        raise RuntimeError("Gemini returned an empty recommendation.")

    return response.text
