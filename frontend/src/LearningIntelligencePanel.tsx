
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import "./LearningIntelligencePanel.css";

type TopicMastery = {
  id: string;
  subject_name: string;
  topic_name: string;
  mastery_score: number | string;
  evidence_count: number;
  correct_count: number;
  incorrect_count: number;
  confidence_level: "low" | "medium" | "high";
  updated_at?: string;
};

type Misconception = {
  id: string;
  subject_name: string;
  topic_name: string;
  misconception_type: string;
  description: string;
  student_answer: string | null;
  expected_answer: string | null;
  confidence_level: "low" | "medium" | "high";
  status: string;
  created_at: string;
};

type RevisionTask = {
  id: string;
  subject_name: string;
  topic_name: string;
  task_type: "revision" | "practice_quiz" | "retention_test";
  title: string;
  description: string | null;
  reason: string | null;
  scheduled_for: string;
  status: "pending" | "completed" | "skipped";
};

type ApiResult = {
  detail?: string;
  message?: string;
  topics_analyzed?: number;
  questions_analyzed?: number;
  misconceptions_saved?: number;
  new_tasks_generated?: number;
};

const API_PATHS = {
  mastery: "/learning-intelligence/mastery/refresh",
  misconceptions: "/learning-intelligence/misconceptions/analyze",
  revision: "/learning-intelligence/revision/generate",
};

async function postAuthenticated(path: string): Promise<ApiResult> {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) throw sessionError;

  if (!session?.access_token) {
    throw new Error("Your login session has expired. Please log in again.");
  }

  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

  if (!apiBaseUrl) {
    throw new Error(
      "Backend URL is missing. Check VITE_API_BASE_URL in frontend/.env."
    );
  }

  const response = await fetch(
    `${apiBaseUrl.replace(/\/+$/, "")}${path}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    }
  );

  let result: ApiResult = {};

  try {
    result = await response.json();
  } catch {
    throw new Error("The backend returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(
      result.detail || `Request failed with status ${response.status}.`
    );
  }

  return result;
}

function getMasteryClass(score: number): string {
  if (score >= 85) return "strong";
  if (score >= 70) return "good";
  if (score >= 41) return "developing";
  return "needs-practice";
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function LearningIntelligencePanel() {
  const [masteryRecords, setMasteryRecords] = useState<TopicMastery[]>([]);
  const [misconceptions, setMisconceptions] = useState<Misconception[]>([]);
  const [revisionTasks, setRevisionTasks] = useState<RevisionTask[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(
    null
  );
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const loadLearningIntelligence = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [masteryResult, misconceptionResult, taskResult] =
        await Promise.all([
          supabase
            .from("student_topic_mastery")
            .select(
              "id, subject_name, topic_name, mastery_score, evidence_count, correct_count, incorrect_count, confidence_level, updated_at"
            )
            .order("mastery_score", { ascending: true }),

          supabase
            .from("student_misconceptions")
            .select(
              "id, subject_name, topic_name, misconception_type, description, student_answer, expected_answer, confidence_level, status, created_at"
            )
            .eq("status", "active")
            .order("created_at", { ascending: false }),

          supabase
            .from("student_revision_tasks")
            .select(
              "id, subject_name, topic_name, task_type, title, description, reason, scheduled_for, status"
            )
            .eq("status", "pending")
            .order("scheduled_for", { ascending: true })
            .limit(100),
        ]);

      if (masteryResult.error) throw masteryResult.error;
      if (misconceptionResult.error) throw misconceptionResult.error;
      if (taskResult.error) throw taskResult.error;

      setMasteryRecords(
        (masteryResult.data ?? []) as TopicMastery[]
      );

      setMisconceptions(
        (misconceptionResult.data ?? []) as Misconception[]
      );

      setRevisionTasks(
        (taskResult.data ?? []) as RevisionTask[]
      );

      setUpdatedAt(new Date());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load learning intelligence data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLearningIntelligence();
  }, [loadLearningIntelligence]);


  
useEffect(() => {
  const handleLearningUpdate = () => {
    void loadLearningIntelligence();
  };

  window.addEventListener(
    "learning-intelligence-updated",
    handleLearningUpdate
  );

  return () => {
    window.removeEventListener(
      "learning-intelligence-updated",
      handleLearningUpdate
    );
  };
}, [loadLearningIntelligence]);


  async function refreshLearningPlan() {
    setRefreshing(true);
    setError("");
    setMessage("");

    try {
      // Run the three existing backend operations in sequence.
      // Each operation depends on the data produced by the previous one.
      const masteryResult = await postAuthenticated(API_PATHS.mastery);

      const misconceptionResult = await postAuthenticated(
        API_PATHS.misconceptions
      );

      const revisionResult = await postAuthenticated(API_PATHS.revision);

      await loadLearningIntelligence();

      setMessage(
        `Learning intelligence updated. ` +
        `${masteryResult.topics_analyzed ?? 0} topics analysed, ` +
        `${misconceptionResult.misconceptions_saved ?? 0} new possible misconceptions saved, ` +
        `${revisionResult.new_tasks_generated ?? 0} new revision tasks created.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update your learning plan."
      );
    } finally {
      setRefreshing(false);
    }
  }

  async function completeRevisionTask(taskId: string) {
    setCompletingTaskId(taskId);
    setError("");
    setMessage("");

    try {
      const { error: updateError } = await supabase
        .from("student_revision_tasks")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
        })
        .eq("id", taskId)
        .eq("status", "pending");

      if (updateError) throw updateError;

      setMessage("Revision task marked as completed.");

      await loadLearningIntelligence();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not complete this revision task."
      );
    } finally {
      setCompletingTaskId(null);
    }
  }

  const weakTopics = masteryRecords.filter(
    (item) => Number(item.mastery_score) < 70
  ).length;

  return (
    <section className="learning-intelligence-panel" id="learning-intelligence">
      <div className="li-heading">
        <div>
          <span className="li-eyebrow">PERSONALIZED LEARNING</span>
          <h2>AI Learning Intelligence</h2>
          <p>
            Understand your learning gaps, track topic mastery, and follow
            your personalized revision plan.
          </p>
        </div>

        <button
          type="button"
          className="li-refresh-button"
          onClick={() => void refreshLearningPlan()}
          disabled={refreshing || loading}
        >
          {refreshing ? "Updating..." : "Update Learning Plan"}
        </button>
      </div>

      {error && (
        <p className="li-error" role="alert">
          {error}
        </p>
      )}

      {message && (
        <p className="li-message" role="status">
          {message}
        </p>
      )}

      {loading ? (
        <p className="li-loading">Loading your learning intelligence...</p>
      ) : (
        <>
          <div className="li-summary-grid">
            <article className="li-summary-card">
              <span>Topics assessed</span>
              <strong>{masteryRecords.length}</strong>
            </article>

            <article className="li-summary-card">
              <span>Topics to practise</span>
              <strong>{weakTopics}</strong>
            </article>

            <article className="li-summary-card">
              <span>Active possible misconceptions</span>
              <strong>{misconceptions.length}</strong>
            </article>

            <article className="li-summary-card">
              <span>Pending revision tasks</span>
              <strong>{revisionTasks.length}</strong>
            </article>
          </div>

          <div className="li-section-grid">
            <article className="li-card">
              <div className="li-card-heading">
                <div>
                  <h3>Topic Mastery</h3>
                  <p>Your estimated understanding by topic.</p>
                </div>
                <span className="li-icon">📊</span>
              </div>

              {masteryRecords.length === 0 ? (
                <p className="li-empty">
                  Complete a quiz and update your learning plan to see topic
                  mastery.
                </p>
              ) : (
                <div className="li-mastery-list">
                  {masteryRecords.map((item) => {
                    const score = Math.max(
                      0,
                      Math.min(100, Number(item.mastery_score) || 0)
                    );

                    return (
                      <div
                        className="li-mastery-item"
                        key={item.id}
                      >
                        <div className="li-mastery-top">
                          <div>
                            <strong>{item.topic_name}</strong>
                            <span>{item.subject_name}</span>
                          </div>

                          <strong>{score.toFixed(1)}%</strong>
                        </div>

                        <div
                          className="li-progress-track"
                          role="progressbar"
                          aria-valuenow={score}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`${item.topic_name} estimated mastery`}
                        >
                          <div
                            className={`li-progress-fill ${getMasteryClass(score)}`}
                            style={{ width: `${score}%` }}
                          />
                        </div>

                        <div className="li-mastery-meta">
                          <span>
                            {item.correct_count} correct ·{" "}
                            {item.incorrect_count} incorrect
                          </span>
                          <span>
                            {item.evidence_count} assessed ·{" "}
                            {item.confidence_level} confidence
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="li-footnote">
                Mastery is an estimate based on recorded quiz answers.
                Confidence depends on the amount of assessment evidence.
              </p>
            </article>

            <article className="li-card">
              <div className="li-card-heading">
                <div>
                  <h3>Misconception Detective</h3>
                  <p>Possible misunderstandings identified from your answers.</p>
                </div>
                <span className="li-icon">🧠</span>
              </div>

              {misconceptions.length === 0 ? (
                <p className="li-empty">
                  No active possible misconceptions found. Complete more
                  quizzes to build learning evidence.
                </p>
              ) : (
                <div className="li-misconception-list">
                  {misconceptions.map((item) => (
                    <article
                      className="li-misconception-item"
                      key={item.id}
                    >
                      <div className="li-misconception-top">
                        <strong>{item.topic_name}</strong>
                        <span className={`li-confidence ${item.confidence_level}`}>
                          {item.confidence_level} confidence
                        </span>
                      </div>

                      <span className="li-subject">
                        {item.subject_name} ·{" "}
                        {item.misconception_type.replaceAll("_", " ")}
                      </span>

                      <p>{item.description}</p>

                      {item.student_answer && (
                        <div className="li-answer-box">
                          <span>Your answer</span>
                          <strong>{item.student_answer}</strong>
                        </div>
                      )}

                      {item.expected_answer && (
                        <div className="li-answer-box">
                          <span>Expected answer</span>
                          <strong>{item.expected_answer}</strong>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </article>
          </div>

          <article
  className="li-card li-revision-card"
  id="revision-planner"
>
            <div className="li-card-heading">
              <div>
                <h3>My Adaptive Revision Planner</h3>
                <p>
                  Complete these activities to strengthen your understanding.
                </p>
              </div>
              <span className="li-icon">📅</span>
            </div>

            {revisionTasks.length === 0 ? (
              <p className="li-empty">
                No pending revision tasks. Update your learning plan after
                completing a quiz to check for new recommendations.
              </p>
            ) : (
              <div className="li-task-list">
                {revisionTasks.map((task) => (
                  <article className="li-task-item" key={task.id}>
                    <div className="li-task-content">
                      <div className="li-task-top">
                        <strong>{task.title}</strong>
                        <span className={`li-task-type ${task.task_type}`}>
                          {task.task_type.replaceAll("_", " ")}
                        </span>
                      </div>

                      <span className="li-subject">
                        {task.subject_name} · {task.topic_name}
                      </span>

                      {task.description && <p>{task.description}</p>}

                      {task.reason && (
                        <p className="li-task-reason">
                          Why recommended: {task.reason}
                        </p>
                      )}

                      <span className="li-task-date">
                        Scheduled: {formatDate(task.scheduled_for)}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="li-complete-button"
                      onClick={() => void completeRevisionTask(task.id)}
                      disabled={completingTaskId === task.id}
                    >
                      {completingTaskId === task.id
                        ? "Saving..."
                        : "Mark completed"}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </article>

          {updatedAt && (
            <p className="li-updated">
              Data loaded: {updatedAt.toLocaleTimeString()}
            </p>
          )}

          <button
            type="button"
            className="li-secondary-refresh"
            onClick={() => void loadLearningIntelligence()}
            disabled={loading || refreshing}
          >
            Refresh displayed data
          </button>
        </>
      )}
    </section>
  );
}

export default LearningIntelligencePanel;
