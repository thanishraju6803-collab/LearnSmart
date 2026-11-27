
import json
from typing import Any

from google.genai import types
from gemini_service import client


MISCONCEPTION_MODEL = "gemini-3.5-flash-lite"

ALLOWED_TYPES = {
    "concept_confusion",
    "definition_gap",
    "terminology_confusion",
    "application_error",
    "reasoning_error",
    "unclear",
}

ALLOWED_CONFIDENCE = {"low", "medium", "high"}


def parse_question_list(value: Any) -> list:
    """Safely convert stored JSON data into a list."""

    if isinstance(value, list):
        return value

    if isinstance(value, str):
        try:
            result = json.loads(value)
            return result if isinstance(result, list) else []
        except json.JSONDecodeError:
            return []

    return []


def get_option_text(options: list, answer: Any) -> str:
    """Find the text corresponding to a selected option ID."""

    if answer is None:
        return "Not provided"

    answer_id = str(answer).strip()

    for option in options:
        if not isinstance(option, dict):
            continue

        if str(option.get("id", "")).strip() == answer_id:
            return str(option.get("text", answer_id))

    return answer_id


def prepare_pending_evidence(
    attempts: list[dict],
    existing_keys: set,
    user_id: str,
) -> list[dict]:
    """Prepare incorrect answers that have not already been analysed."""

    pending = []

    for attempt in attempts:
        attempt_id = attempt.get("id")

        if attempt_id is None:
            continue

        source_attempt_id = str(attempt_id)

        questions = parse_question_list(
            attempt.get("incorrect_questions")
        )

        # Fallback: use incorrect reviewed questions if necessary.
        if not questions:
            reviewed = parse_question_list(
                attempt.get("reviewed_questions")
            )

            questions = [
                question
                for question in reviewed
                if isinstance(question, dict)
                and question.get("is_correct") is False
            ]

        for index, question in enumerate(questions):

            if not isinstance(question, dict):
                continue

            question_id = str(
                question.get("id", index + 1)
            )

            key = (source_attempt_id, question_id)

            if key in existing_keys:
                continue

            options = question.get("options", [])

            if not isinstance(options, list):
                options = []

            selected_answer = question.get("selected_answer")
            correct_answer = question.get("correct_answer")

            selected_text = get_option_text(
                options,
                selected_answer,
            )

            correct_text = get_option_text(
                options,
                correct_answer,
            )

            topic = (
                question.get("topic_name")
                or attempt.get("topic_name")
                or "Uncategorized"
            )

            # Include the attempt ID so question IDs from
            # different attempts cannot be confused.
            evidence_id = f"{source_attempt_id}::{question_id}"

            pending.append({
                "evidence_id": evidence_id,
                "user_id": user_id,
                "source_attempt_id": source_attempt_id,
                "source_question_id": question_id,
                "subject_name": (
                    attempt.get("subject_name") or "General"
                ),
                "topic_name": str(topic),
                "question": str(
                    question.get("question", "")
                ),
                "student_answer": selected_text,
                "expected_answer": correct_text,
                "explanation": str(
                    question.get("explanation", "")
                ),
            })

    return pending


def analyze_misconception_batch(
    evidence_batch: list[dict],
) -> list[dict]:
    """Ask Gemini to analyse a batch of incorrect answers."""

    if not evidence_batch:
        return []

    prompt = f"""
You are an educational misconception analysis assistant.

Analyse the following incorrect student quiz answers.

Your goal is to identify a POSSIBLE conceptual misunderstanding,
not to assume that every wrong answer proves a misconception.

For each evidence item, consider:
- The question.
- The student's selected answer.
- The expected correct answer.
- The topic.
- The provided educational explanation.

Rules:
1. Only use the supplied evidence.
2. Do not invent additional student behaviour or learning history.
3. Explain the possible confusion in simple language.
4. A single incorrect answer is limited evidence.
5. Use low confidence when the reason is uncertain.
6. If no clear conceptual misconception can be identified,
   use the type "unclear" and confidence "low".
7. Do not repeat the correct answer as the misconception.
8. Return one analysis per evidence item.

Allowed misconception types:
- concept_confusion
- definition_gap
- terminology_confusion
- application_error
- reasoning_error
- unclear

Allowed confidence levels:
- low
- medium
- high

Return only valid JSON in this exact structure:

{{
  "analyses": [
    {{
      "evidence_id": "the exact supplied evidence_id",
      "misconception_type": "one allowed type",
      "description": "Simple explanation of the possible misunderstanding",
      "confidence_level": "low, medium, or high"
    }}
  ]
}}

STUDENT QUIZ EVIDENCE:

{json.dumps(evidence_batch, ensure_ascii=False)}
"""

    response = client.models.generate_content(
        model=MISCONCEPTION_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=0.2,
            max_output_tokens=2500,
            response_mime_type="application/json",
        ),
    )

    response_text = response.text

    if not response_text:
        raise RuntimeError(
            "Gemini returned an empty misconception analysis."
        )

    parsed = json.loads(response_text)

    analyses = parsed.get("analyses", [])

    if not isinstance(analyses, list):
        raise RuntimeError(
            "Gemini returned an invalid analysis structure."
        )

    evidence_map = {
        item["evidence_id"]: item
        for item in evidence_batch
    }

    saved_records = []

    for analysis in analyses:

        if not isinstance(analysis, dict):
            continue

        evidence_id = analysis.get("evidence_id")
        original = evidence_map.get(evidence_id)

        # Do not accept unknown IDs or invented evidence.
        if original is None:
            continue

        misconception_type = str(
            analysis.get("misconception_type", "unclear")
        ).lower()

        if misconception_type not in ALLOWED_TYPES:
            misconception_type = "unclear"

        confidence = str(
            analysis.get("confidence_level", "low")
        ).lower()

        if confidence not in ALLOWED_CONFIDENCE:
            confidence = "low"

        description = str(
            analysis.get("description", "")
        ).strip()

        if not description:
            continue

        saved_records.append({
            "user_id": original["user_id"],
            "source_attempt_id": original["source_attempt_id"],
            "source_question_id": original["source_question_id"],
            "subject_name": original["subject_name"],
            "topic_name": original["topic_name"],
            "misconception_type": misconception_type,
            "description": description[:2000],
            "example_question": original["question"][:2000],
            "student_answer": original["student_answer"][:1000],
            "expected_answer": original["expected_answer"][:1000],
            "confidence_level": confidence,
            "status": "active",
        })

    return saved_records
