
from datetime import datetime, timedelta, time, timezone


def build_revision_tasks(
    user_id: str,
    mastery_records: list[dict],
    active_misconceptions: list[dict],
    pending_tasks: list[dict],
) -> list[dict]:
    """
    Build personalized revision tasks from topic mastery
    and active misconception records.
    """

    # Normalize subject/topic names for comparisons.
    def topic_key(subject, topic):
        return (
            str(subject or "").strip().casefold(),
            str(topic or "").strip().casefold(),
        )

    # Find topics that already have pending tasks.
    pending_topic_keys = {
        topic_key(
            task.get("subject_name"),
            task.get("topic_name"),
        )
        for task in pending_tasks
    }

    # Group active misconceptions by subject and topic.
    misconception_map = {}

    for misconception in active_misconceptions:
        key = topic_key(
            misconception.get("subject_name"),
            misconception.get("topic_name"),
        )

        misconception_map.setdefault(key, []).append(
            misconception
        )

    now = datetime.now(timezone.utc)
    tasks_to_create = []

    for mastery in mastery_records:

        subject = mastery.get("subject_name") or "General"
        topic = mastery.get("topic_name") or "Uncategorized"

        key = topic_key(subject, topic)

        score = float(mastery.get("mastery_score") or 0)
        evidence_count = int(
            mastery.get("evidence_count") or 0
        )

        # Do not schedule topics without assessed evidence.
        if evidence_count == 0:
            continue

        topic_misconceptions = misconception_map.get(
            key, []
        )

        has_active_misconception = bool(
            topic_misconceptions
        )

        # Avoid creating another learning sequence while
        # this topic already has pending revision tasks.
        if key in pending_topic_keys:
            continue

        # Decide the revision schedule.
        if has_active_misconception or score <= 40:

            schedule = [
                (1, "revision"),
                (3, "practice_quiz"),
                (6, "retention_test"),
            ]

        elif score < 70:

            schedule = [
                (1, "revision"),
                (4, "practice_quiz"),
                (8, "retention_test"),
            ]

        elif score < 85:

            schedule = [
                (7, "retention_test"),
            ]

        else:
            continue

        related_misconception = (
            topic_misconceptions[0]
            if topic_misconceptions
            else None
        )

        if related_misconception:
            reason = (
                "An active possible misconception was detected: "
                + related_misconception.get(
                    "description", ""
                )
            )
            misconception_id = related_misconception.get("id")
        else:
            reason = (
                f"Your estimated mastery is {score}%, "
                f"based on {evidence_count} assessed questions."
            )
            misconception_id = None

        # Create stable UTC schedule times.
        for days_from_today, task_type in schedule:

            scheduled_date = (
                now.date() + timedelta(days=days_from_today)
            )

            scheduled_datetime = datetime.combine(
                scheduled_date,
                time(hour=9, minute=0),
                tzinfo=timezone.utc,
            )

            if task_type == "revision":
                title = f"Revise {topic}"
                description = (
                    f"Review the important concepts of {topic} "
                    f"and understand the areas that need improvement."
                )

            elif task_type == "practice_quiz":
                title = f"Practice quiz: {topic}"
                description = (
                    f"Complete practice questions on {topic} "
                    f"to strengthen your understanding."
                )

            else:
                title = f"Retention test: {topic}"
                description = (
                    f"Attempt a follow-up assessment on {topic} "
                    f"to check how well you retained the concepts."
                )

            tasks_to_create.append({
                "user_id": user_id,
                "misconception_id": misconception_id,
                "subject_name": subject,
                "topic_name": topic,
                "task_type": task_type,
                "title": title,
                "description": description,
                "reason": reason,
                "scheduled_for": scheduled_datetime.isoformat(),
                "status": "pending",
            })

        # Prevent duplicate sequences for the same topic
        # within this generation request.
        pending_topic_keys.add(key)

    return tasks_to_create


def save_revision_tasks(
    user_client,
    tasks: list[dict],
) -> list[dict]:
    """Save revision tasks without overwriting completed tasks."""

    if not tasks:
        return []

    result = (
        user_client.table("student_revision_tasks")
        .upsert(
            tasks,
            on_conflict=(
                "user_id,subject_name,topic_name,"
                "task_type,scheduled_for"
            ),
            ignore_duplicates=True,
        )
        .execute()
    )

    return result.data or []
