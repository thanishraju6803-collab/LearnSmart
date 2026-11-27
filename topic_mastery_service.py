
import json
from datetime import datetime, timezone
from typing import Any


def parse_json_list(value: Any) -> list:
    """Convert JSON data into a Python list safely."""

    if isinstance(value, list):
        return value

    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            return parsed if isinstance(parsed, list) else []
        except json.JSONDecodeError:
            return []

    return []


def parse_json_dict(value: Any) -> dict:
    """Convert JSON data into a Python dictionary safely."""

    if isinstance(value, dict):
        return value

    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            return parsed if isinstance(parsed, dict) else {}
        except json.JSONDecodeError:
            return {}

    return {}


def calculate_topic_mastery(attempts: list[dict]) -> list[dict]:
    """
    Calculate topic-wise mastery using reviewed quiz questions.

    Each reviewed question contributes one piece of evidence.
    """

    topic_statistics = {}

    for attempt in attempts:

        subject_name = (
            attempt.get("subject_name") or "General"
        ).strip()

        reviewed_questions = parse_json_list(
            attempt.get("reviewed_questions")
        )

        # Fallback for attempts without reviewed_questions.
        if not reviewed_questions:
            original_questions = parse_json_list(
                attempt.get("questions")
            )

            selected_answers = parse_json_dict(
                attempt.get("selected_answers")
            )

            reviewed_questions = []

            for question in original_questions:
                if not isinstance(question, dict):
                    continue

                question_id = question.get("id")

                if question_id is None:
                    continue

                selected_answer = selected_answers.get(
                    str(question_id)
                )

                if selected_answer is None:
                    continue

                reviewed_questions.append({
                    **question,
                    "selected_answer": selected_answer,
                })

        for question in reviewed_questions:

            if not isinstance(question, dict):
                continue

            topic_name = (
                question.get("topic_name")
                or attempt.get("topic_name")
                or "Uncategorized"
            ).strip()

            if not topic_name:
                topic_name = "Uncategorized"

            selected_answer = question.get("selected_answer")
            correct_answer = question.get("correct_answer")
            is_correct = question.get("is_correct")

            # Use explicit correctness when available.
            if not isinstance(is_correct, bool):

                # Otherwise compare selected and correct answers.
                if selected_answer is None or correct_answer is None:
                    continue

                is_correct = (
                    str(selected_answer).strip().casefold()
                    == str(correct_answer).strip().casefold()
                )

            key = (subject_name, topic_name)

            if key not in topic_statistics:
                topic_statistics[key] = {
                    "subject_name": subject_name,
                    "topic_name": topic_name,
                    "correct_count": 0,
                    "incorrect_count": 0,
                    "last_assessed_at": attempt.get("created_at"),
                }

            stats = topic_statistics[key]

            if is_correct:
                stats["correct_count"] += 1
            else:
                stats["incorrect_count"] += 1

    mastery_records = []

    for stats in topic_statistics.values():

        correct = stats["correct_count"]
        incorrect = stats["incorrect_count"]

        evidence_count = correct + incorrect

        if evidence_count == 0:
            continue

        mastery_score = round(
            (correct / evidence_count) * 100,
            2,
        )

        # Confidence depends on the amount of assessed evidence.
        if evidence_count >= 6:
            confidence_level = "high"
        elif evidence_count >= 3:
            confidence_level = "medium"
        else:
            confidence_level = "low"

        mastery_records.append({
            "subject_name": stats["subject_name"],
            "topic_name": stats["topic_name"],
            "mastery_score": mastery_score,
            "evidence_count": evidence_count,
            "correct_count": correct,
            "incorrect_count": incorrect,
            "confidence_level": confidence_level,
            "last_assessed_at": stats["last_assessed_at"],
        })

    return mastery_records


def sync_topic_mastery(
    user_client,
    user_id: str,
    attempts: list[dict],
) -> list[dict]:
    """Calculate and save topic mastery in Supabase."""

    mastery_records = calculate_topic_mastery(attempts)

    if not mastery_records:
        return []

    current_time = datetime.now(timezone.utc).isoformat()

    for record in mastery_records:
        record["user_id"] = user_id
        record["updated_at"] = current_time

    result = (
        user_client.table("student_topic_mastery")
        .upsert(
            mastery_records,
            on_conflict="user_id,subject_name,topic_name",
        )
        .execute()
    )

    return result.data or mastery_records
