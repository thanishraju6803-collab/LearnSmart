import json
import time

from google.genai import types
from gemini_service import generate_gemini_content


# --------------------------------------------------
# PRACTICE QUIZ AGENT
# --------------------------------------------------

def generate_quiz(
    subject: str,
    question_count: int = 5,
    topic: str = "Mixed practice",
) -> dict:

    prompt = f"""
You are a college-level educational quiz generator.

Subject: {subject}
Requested topic: {topic}
Number of questions: {question_count}

Generate exactly {question_count} multiple-choice questions.

Rules:
- If the requested topic is "Mixed practice", choose a suitable
  specific topic within the subject and identify it.
- Otherwise, focus the quiz on the requested topic.
- Use exactly four options labelled A, B, C and D.
- Provide exactly one correct answer for each question.
- Include a short, accurate explanation.
- Assign a specific topic_name to every question.
- Use clear questions appropriate for college students.
- Return valid JSON only. Do not use Markdown fences.

Return this JSON structure:
{{
  "topic_name": "Python list slicing",
  "questions": [
    {{
      "id": 1,
      "topic_name": "Python list slicing",
      "question": "Example question?",
      "options": [
        {{"id": "A", "text": "First option"}},
        {{"id": "B", "text": "Second option"}},
        {{"id": "C", "text": "Third option"}},
        {{"id": "D", "text": "Fourth option"}}
      ],
      "correct_answer": "A",
      "explanation": "Explanation of the correct answer."
    }}
  ]
}}
"""

    start_time = time.perf_counter()

    try:

        response = generate_gemini_content(
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.3,
                max_output_tokens=5000,
                response_mime_type="application/json",
            ),
        )

    finally:

        elapsed = time.perf_counter() - start_time

        print(
            f"[Performance] Quiz Gemini API time: "
            f"{elapsed:.2f} seconds"
        )

    if not response.text:
        raise RuntimeError(
            "Gemini returned an empty quiz."
        )

    # --------------------------------------------------
    # PARSE GENERATED JSON
    # --------------------------------------------------

    try:
        result = json.loads(response.text)

    except json.JSONDecodeError as error:
        raise ValueError(
            "Gemini returned invalid quiz JSON."
        ) from error

    topic_name = result.get("topic_name")
    questions = result.get("questions")

    if not isinstance(topic_name, str) or not topic_name.strip():
        raise ValueError(
            "Gemini returned an invalid topic name."
        )

    if (
        not isinstance(questions, list)
        or len(questions) != question_count
    ):
        raise ValueError(
            "Gemini returned an invalid number of questions."
        )

    validated_questions = []

    # --------------------------------------------------
    # VALIDATE EACH QUESTION
    # --------------------------------------------------

    for index, question in enumerate(questions, start=1):

        if not isinstance(question, dict):
            raise ValueError(
                "Invalid question format."
            )

        question_text = question.get("question")
        options = question.get("options")
        correct_answer = question.get("correct_answer")
        explanation = question.get("explanation")
        question_topic = question.get(
            "topic_name",
            topic_name
        )

        if (
            not isinstance(question_text, str)
            or not question_text.strip()
        ):
            raise ValueError(
                "A question is missing its text."
            )

        if (
            not isinstance(question_topic, str)
            or not question_topic.strip()
        ):
            question_topic = topic_name

        if not isinstance(options, list) or len(options) != 4:
            raise ValueError(
                "Every question must have four options."
            )

        if not all(
            isinstance(option, dict)
            for option in options
        ):
            raise ValueError(
                "Invalid quiz option."
            )

        option_ids = [
            option.get("id")
            for option in options
        ]

        if (
            len(set(option_ids)) != 4
            or set(option_ids) != {"A", "B", "C", "D"}
        ):
            raise ValueError(
                "Options must use A, B, C and D."
            )

        if not all(
            isinstance(option.get("text"), str)
            and option["text"].strip()
            for option in options
        ):
            raise ValueError(
                "Every option must contain text."
            )

        if correct_answer not in {"A", "B", "C", "D"}:
            raise ValueError(
                "Invalid correct answer."
            )

        if (
            not isinstance(explanation, str)
            or not explanation.strip()
        ):
            raise ValueError(
                "A question is missing its explanation."
            )

        validated_questions.append({
            "id": index,
            "topic_name": question_topic.strip(),
            "question": question_text.strip(),
            "options": [
                {
                    "id": option["id"],
                    "text": option["text"].strip()
                }
                for option in options
            ],
            "correct_answer": correct_answer,
            "explanation": explanation.strip(),
        })

    return {
        "topic_name": topic_name.strip(),
        "questions": validated_questions,
    }