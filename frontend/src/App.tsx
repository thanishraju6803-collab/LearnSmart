import ReactMarkdown from "react-markdown";

import { useEffect, useState } from "react";

import type { FormEvent } from "react";

import type { Session } from "@supabase/supabase-js";

import { supabase } from "./supabase";
import LearningIntelligencePanel from "./LearningIntelligencePanel";

import "./App.css";
import "./LearnSmartRedesign.css";

type Subject = {

  id: string;

  name: string;

  description: string | null;

};

type SyllabusDocument = {
  id: string;
  file_name: string;
  status: "uploaded" | "processing" | "ready" | "failed";
  created_at: string;
};

type SyllabusSource = {
  file_name: string;
  page_number: number | null;
  chunk_index: number;
};

type TutorChat = {

  id: string;

  question: string;

  answer: string;

  created_at: string;

};

type QuizOption = {

  id: "A" | "B" | "C" | "D";

  text: string;

};

type QuizQuestion = {

  id: number;

  topic_name?: string;

  question: string;

  options: QuizOption[];

  correct_answer?: "A" | "B" | "C" | "D";

  explanation?: string;

};

type GeneratedQuiz = {

  subject: string;

  topic_name: string;

  questions: QuizQuestion[];

  answer_key: Record<string, "A" | "B" | "C" | "D">;

  explanations: Record<string, string>;

};

type QuizResult = {

  score: number;

  total_questions: number;

  percentage: number;

  reviewed_questions: (QuizQuestion & {

    selected_answer?: string;

    is_correct: boolean;

  })[];

};

type ProgressAttempt = {

  id: string;

  subject_name: string;

  score: number;

  total_questions: number;

  created_at: string;

};

type TopicEvidenceAttempt = {

  id: string;

  subject_name: string;

  topic_name: string | null;

  incorrect_questions: unknown;

  reviewed_questions: unknown;

  created_at: string;

};

type TopicSummaryItem = {

  subject: string;

  topic: string;

  attempts: number;

  incorrect_answers: number;

};

type SubjectPerformance = {

  subject: string;

  attempts: number;

  average: number;

};

type LearnSmartNavItem = {
  key: string;
  label: string;
  target: string;
  icon: string;
};

type LearnSmartNavGroup = {
  group: string;
  items: LearnSmartNavItem[];
};

const LEARNSMART_NAV: LearnSmartNavGroup[] = [
  {
    group: "Workspace",
    items: [
      { key: "overview", label: "Overview", target: "dashboard-overview", icon: "⌂" },
      { key: "subjects", label: "My Subjects", target: "my-subjects", icon: "▤" },
    ],
  },
  {
    group: "Learning",
    items: [
      { key: "tutor", label: "AI Tutor", target: "ai-tutor", icon: "✦" },
      { key: "quiz", label: "Practice Quiz", target: "practice-quiz", icon: "✓" },
      { key: "syllabus", label: "My Syllabus", target: "syllabus-agent", icon: "▧" },
    ],
  },
  {
    group: "Intelligence",
    items: [
      { key: "progress", label: "My Progress", target: "learning-progress", icon: "↗" },
      { key: "intelligence", label: "Learning Intelligence", target: "learning-intelligence", icon: "◉" },
      { key: "revision", label: "Revision Planner", target: "revision-planner", icon: "◷" },
    ],
  },
];

function App() {

  // Appearance and navigation state for the redesigned dashboard.
  const [themeMode, setThemeMode] = useState<"light" | "dark">(() => {
    try {
      return window.localStorage.getItem("learnsmart-theme") === "dark"
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("overview");

  // Authentication state

  const [session, setSession] = useState<Session | null>(null);

  const [checkingSession, setCheckingSession] = useState(true);

  const [mode, setMode] = useState<"login" | "register">("login");

  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const [message, setMessage] = useState("");

  const [loading, setLoading] = useState(false);

  // Subject management state

  const [subjects, setSubjects] = useState<Subject[]>([]);

  const [subjectName, setSubjectName] = useState("");

  const [subjectDescription, setSubjectDescription] = useState("");

  const [subjectsLoading, setSubjectsLoading] = useState(false);

  // AI Tutor state

  const [tutorQuestion, setTutorQuestion] = useState("");

  const [tutorAnswer, setTutorAnswer] = useState("");

  const [tutorError, setTutorError] = useState("");

  const [tutorLoading, setTutorLoading] = useState(false);

  const [currentSavedChatId, setCurrentSavedChatId] = useState<string | null>(

    null

  );

  // Persistent chat history state

  const [chatHistory, setChatHistory] = useState<TutorChat[]>([]);

  const [historyLoading, setHistoryLoading] = useState(false);

  const [historyError, setHistoryError] = useState("");

  const [deletingChatId, setDeletingChatId] = useState<string | null>(null);

const [quizSubject, setQuizSubject] = useState("Python");

const [quizCount, setQuizCount] = useState(5);

const [quizLoading, setQuizLoading] = useState(false);

const [quizSubmitting, setQuizSubmitting] = useState(false);

const [quizError, setQuizError] = useState("");

const [generatedQuiz, setGeneratedQuiz] = useState<GeneratedQuiz | null>(null);

const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});

const [quizResult, setQuizResult] = useState<QuizResult | null>(null);

const [quizHistory, setQuizHistory] = useState<any[]>([]);

const [quizHistoryLoading, setQuizHistoryLoading] = useState(false);

  // Learning Progress Agent state

  const [progressAttempts, setProgressAttempts] = useState<ProgressAttempt[]>([]);

  const [progressLoading, setProgressLoading] = useState(false);

  const [progressError, setProgressError] = useState("");

  const [progressRecommendation, setProgressRecommendation] = useState("");

  const [recommendationLoading, setRecommendationLoading] = useState(false);

const [topicRecommendations, setTopicRecommendations] = useState("");

const [topicRecommendationLoading, setTopicRecommendationLoading] = useState(false);

const [topicRecommendationError, setTopicRecommendationError] = useState("");

const [topicSummary, setTopicSummary] = useState<TopicSummaryItem[]>([]);

  // Syllabus-Aware Learning Agent state
  const [syllabusDocuments, setSyllabusDocuments] = useState<SyllabusDocument[]>([]);
  const [syllabusFile, setSyllabusFile] = useState<File | null>(null);
  const [syllabusUploadLoading, setSyllabusUploadLoading] = useState(false);
  const [syllabusUploadError, setSyllabusUploadError] = useState("");
  const [syllabusUploadMessage, setSyllabusUploadMessage] = useState("");
  const [syllabusDocumentsLoading, setSyllabusDocumentsLoading] = useState(false);
  const [syllabusQuestion, setSyllabusQuestion] = useState("");
  const [selectedSyllabusId, setSelectedSyllabusId] = useState("");
  const [syllabusAnswer, setSyllabusAnswer] = useState("");
  const [syllabusSources, setSyllabusSources] = useState<SyllabusSource[]>([]);
  const [syllabusAskLoading, setSyllabusAskLoading] = useState(false);
  const [syllabusAskError, setSyllabusAskError] = useState("");


  // Persist the student's light/dark theme preference.
  useEffect(() => {
    try {
      window.localStorage.setItem("learnsmart-theme", themeMode);
    } catch {
      console.warn("Could not save LearnSmart theme preference.");
    }
  }, [themeMode]);

  // Keep the sidebar's active item in sync with the visible section.
  useEffect(() => {
    if (!session) return;

    const sectionIds = LEARNSMART_NAV.flatMap((group) =>
      group.items.map((item) => ({ id: item.target, key: item.key }))
    );

    const observedSections = sectionIds
      .map((item) => ({ ...item, element: document.getElementById(item.id) }))
      .filter((item) => item.element !== null);

    if (observedSections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visibleEntries.length > 0) {
          const visibleId = visibleEntries[0].target.id;
          const matchingSection = observedSections.find(
            (item) => item.id === visibleId
          );
          if (matchingSection) setActiveNav(matchingSection.key);
        }
      },
      {
        root: null,
        rootMargin: "-18% 0px -65% 0px",
        threshold: [0, 0.15, 0.3, 0.5],
      }
    );

    observedSections.forEach((item) => {
      if (item.element) observer.observe(item.element);
    });

    return () => observer.disconnect();
  }, [session?.user.id]);

  // Check existing Supabase session and listen for login/logout.

  useEffect(() => {

    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {

      if (!mounted) return;

      if (error) {

        setMessage(error.message);

      }

      setSession(data.session);

      setCheckingSession(false);

    });

    const {

      data: { subscription },

    } = supabase.auth.onAuthStateChange((_event, newSession) => {

      setSession(newSession);

    });

    return () => {

      mounted = false;

      subscription.unsubscribe();

    };

  }, []);

  // Load subjects and saved conversations when the student changes.

  useEffect(() => {

    if (session) {

      void loadSubjects();

      void loadChatHistory();

      void loadQuizHistory();

      void loadProgressData();

    } else {

      setSubjects([]);

      setChatHistory([]);

      setQuizHistory([]);

      setProgressAttempts([]);

      setProgressRecommendation("");

      setProgressError("");

      setGeneratedQuiz(null);

      setQuizAnswers({});

      setQuizResult(null);

      setTutorAnswer("");

      setCurrentSavedChatId(null);

      setHistoryError("");

    }

  }, [session?.user.id]);

  

  // Load subjects from Supabase.

  async function loadSubjects() {

    setSubjectsLoading(true);

    try {

      const { data, error } = await supabase

        .from("subjects")

        .select("id, name, description")

        .order("created_at", { ascending: false });

      if (error) throw error;

      setSubjects(data ?? []);

    } catch (error) {

      setMessage(

        error instanceof Error ? error.message : "Could not load subjects."

      );

    } finally {

      setSubjectsLoading(false);

    }

  }

  // Load the student's latest 50 saved conversations.

  async function loadChatHistory() {

    setHistoryLoading(true);

    setHistoryError("");

    try {

      const { data, error } = await supabase

        .from("tutor_chat_history")

        .select("id, question, answer, created_at")

        .order("created_at", { ascending: false })

        .limit(50);

      if (error) throw error;

      setChatHistory(data ?? []);

    } catch (error) {

      setHistoryError(

        error instanceof Error

          ? error.message

          : "Could not load chat history."

      );

    } finally {

      setHistoryLoading(false);

    }

  }

  // Register or log in through Supabase.

  async function handleAuth(event: FormEvent<HTMLFormElement>) {

    event.preventDefault();

    setLoading(true);

    setMessage("");

    try {

      if (mode === "register") {

        const { data, error } = await supabase.auth.signUp({

          email,

          password,

        });

        if (error) throw error;

        setMessage(

          data.session

            ? "Account created successfully."

            : "Account created. Check your email if verification is required."

        );

      } else {

        const { error } = await supabase.auth.signInWithPassword({

          email,

          password,

        });

        if (error) throw error;

        setMessage("Login successful!");

      }

    } catch (error) {

      setMessage(

        error instanceof Error ? error.message : "Authentication failed."

      );

    } finally {

      setLoading(false);

    }

  }

  // Add a subject to Supabase.

  async function addSubject(event: FormEvent<HTMLFormElement>) {

    event.preventDefault();

    if (!session) return;

    const name = subjectName.trim();

    if (!name) {

      setMessage("Please enter a subject name.");

      return;

    }

    setLoading(true);

    setMessage("");

    try {

      const { error } = await supabase.from("subjects").insert({

        user_id: session.user.id,

        name,

        description: subjectDescription.trim() || null,

      });

      if (error) throw error;

      setSubjectName("");

      setSubjectDescription("");

      setMessage("Subject added successfully!");

      await loadSubjects();

    } catch (error) {

      setMessage(

        error instanceof Error ? error.message : "Could not add subject."

      );

    } finally {

      setLoading(false);

    }

  }

  // Ask Gemini through the authenticated FastAPI endpoint.

  async function askTutor(event: FormEvent<HTMLFormElement>) {

    event.preventDefault();

    const question = tutorQuestion.trim();

    if (question.length < 3) {

      setTutorError("Please enter a question with at least 3 characters.");

      return;

    }

    setTutorLoading(true);

    setTutorError("");

    setTutorAnswer("");

    setCurrentSavedChatId(null);

    setHistoryError("");

    try {

      // Get the current Supabase session and access token.

      const {

        data: { session: currentSession },

        error: sessionError,

      } = await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const accessToken = currentSession?.access_token;

      if (!accessToken || !currentSession) {

        throw new Error("Your session has expired. Please log in again.");

      }

      const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

      if (!apiBaseUrl) {

        throw new Error(

          "Backend URL is missing. Add VITE_API_BASE_URL to frontend/.env and restart Vite."

        );

      }

      // Send the question to FastAPI.

      const response = await fetch(

        `${apiBaseUrl.replace(/\/+$/, "")}/ask`,

        {

          method: "POST",

          headers: {

            "Content-Type": "application/json",

            Authorization: `Bearer ${accessToken}`,

          },

          body: JSON.stringify({ question }),

        }

      );

      const result = await response.json();

      if (!response.ok) {

        if (response.status === 401) {

          throw new Error(

            "Your login session is invalid or expired. Please log in again."

          );

        }

        throw new Error(

          result.detail ||

            `The AI Tutor request failed (${response.status}). Please try again.`

        );

      }

      if (typeof result.answer !== "string" || !result.answer.trim()) {

        throw new Error("The AI Tutor returned an empty answer.");

      }

      // Display the answer immediately.

      setTutorAnswer(result.answer);

      // Save the question and answer in Supabase.

      try {

        const { data: savedChat, error: saveError } = await supabase

          .from("tutor_chat_history")

          .insert({

            user_id: currentSession.user.id,

            question,

            answer: result.answer,

          })

          .select("id, question, answer, created_at")

          .single();

        if (saveError) throw saveError;

        if (savedChat) {

          setCurrentSavedChatId(savedChat.id);

          setChatHistory((previous) =>

            [savedChat, ...previous]

              .filter(

                (chat, index, all) =>

                  all.findIndex((item) => item.id === chat.id) === index

              )

              .slice(0, 50)

          );

          setHistoryError("");

        }

      } catch (saveError) {

        // Keep the AI answer visible if saving fails.

        setHistoryError(

          `Your answer was generated, but history could not be saved: ${

            saveError instanceof Error

              ? saveError.message

              : "Unknown database error."

          }`

        );

      }

    } catch (error) {

      setTutorError(

        error instanceof Error

          ? error.message

          : "Could not connect to the AI Tutor. Please try again."

      );

    } finally {

      setTutorLoading(false);

    }

  }

  // Delete one of the student's saved conversations.

  async function deleteChat(chatId: string) {

    setDeletingChatId(chatId);

    setHistoryError("");

    try {

      const { error } = await supabase

        .from("tutor_chat_history")

        .delete()

        .eq("id", chatId);

      if (error) throw error;

      setChatHistory((previous) =>

        previous.filter((chat) => chat.id !== chatId)

      );

      if (currentSavedChatId === chatId) {

        setCurrentSavedChatId(null);

        setTutorAnswer("");

      }

    } catch (error) {

      setHistoryError(

        error instanceof Error

          ? error.message

          : "Could not delete this conversation."

      );

    } finally {

      setDeletingChatId(null);

    }

  }

  // Generate a quiz using the authenticated FastAPI endpoint.

  async function generatePracticeQuiz(event: FormEvent<HTMLFormElement>) {

    event.preventDefault();

    setQuizLoading(true);

    setQuizError("");

    setGeneratedQuiz(null);

    setQuizAnswers({});

    setQuizResult(null);

    try {

      const {

        data: { session: currentSession },

        error: sessionError,

      } = await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      if (!currentSession?.access_token) {

        throw new Error("Your session has expired. Please log in again.");

      }

      const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

      if (!apiBaseUrl) {

        throw new Error(

          "Backend URL is missing. Add VITE_API_BASE_URL to frontend/.env and restart Vite."

        );

      }

      const response = await fetch(

        `${apiBaseUrl.replace(/\/+$/, "")}/quiz/generate`,

        {

          method: "POST",

          headers: {

            "Content-Type": "application/json",

            Authorization: `Bearer ${currentSession.access_token}`,

          },

          body: JSON.stringify({

            subject: quizSubject,

            question_count: quizCount,

            topic: "Mixed practice",

          }),

        }

      );

      const result = await response.json();

      if (!response.ok) {

        throw new Error(result.detail || "Quiz generation failed.");

      }

      setGeneratedQuiz(result as GeneratedQuiz);

    } catch (error) {

      setQuizError(

        error instanceof Error ? error.message : "Could not generate the quiz."

      );

    } finally {

      setQuizLoading(false);

    }

  }

  // Submit answers to FastAPI and save the completed attempt in Supabase.

  async function submitPracticeQuiz() {

    if (!generatedQuiz) return;

    if (Object.keys(quizAnswers).length !== generatedQuiz.questions.length) {

      setQuizError("Please answer every question before submitting.");

      return;

    }

    setQuizSubmitting(true);

    setQuizError("");

    try {

      const {

        data: { session: currentSession },

        error: sessionError,

      } = await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      if (!currentSession?.access_token) {

        throw new Error("Your session has expired. Please log in again.");

      }

      const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

      if (!apiBaseUrl) {

        throw new Error(

          "Backend URL is missing. Add VITE_API_BASE_URL to frontend/.env and restart Vite."

        );

      }

      // Prototype flow: the browser sends answer keys back for evaluation.

      // For formal assessments, keep keys on the server and validate by quiz ID.

      const questionsForEvaluation = generatedQuiz.questions.map((question) => ({

        ...question,

        correct_answer: generatedQuiz.answer_key[String(question.id)],

        explanation: generatedQuiz.explanations[String(question.id)],

      }));

      const response = await fetch(

        `${apiBaseUrl.replace(/\/+$/, "")}/quiz/submit`,

        {

          method: "POST",

          headers: {

            "Content-Type": "application/json",

            Authorization: `Bearer ${currentSession.access_token}`,

          },

          body: JSON.stringify({

            subject: generatedQuiz.subject,

            questions: questionsForEvaluation,

            selected_answers: quizAnswers,

          }),

        }

      );

      const result = await response.json();

      if (!response.ok) {

        throw new Error(result.detail || "Quiz submission failed.");

      }

setQuizResult(result as QuizResult);

const incorrectQuestions = result.reviewed_questions.filter(

  (question: { is_correct: boolean }) => !question.is_correct

);

const { error: saveError } = await supabase

  .from("quiz_attempts")

  .insert({

    user_id: currentSession.user.id,

    subject_name: generatedQuiz.subject,

    topic_name: generatedQuiz.topic_name || "Mixed practice",

    questions: questionsForEvaluation,

    selected_answers: quizAnswers,

    score: result.score,

    total_questions: result.total_questions,

    incorrect_questions: incorrectQuestions,

    reviewed_questions: result.reviewed_questions,

  });

if (saveError) {

  console.error("QUIZ SAVE ERROR:", saveError);

  setQuizError(

    `Your answers were evaluated, but saving failed: ${saveError.message}`

  );


} else {
  // The quiz has been saved successfully. Keep the existing history views fresh.
  await loadQuizHistory();
  await loadProgressData();

  // Start intelligence processing without blocking quiz completion.
  void refreshLearningIntelligenceAfterQuiz(
    currentSession.access_token
  )
    .then(() => {
      setMessage(
        "Quiz saved successfully! Your learning intelligence has been updated."
      );
    })
    .catch((refreshError) => {
      console.error(
        "LEARNING INTELLIGENCE REFRESH ERROR:",
        refreshError
      );
      setMessage(
        "Quiz saved successfully, but learning insights could not be refreshed. Use Update Learning Plan to retry."
      );
    });
}


    } catch (error) {

      setQuizError(

        error instanceof Error ? error.message : "Could not submit your quiz."

      );

    } finally {

      setQuizSubmitting(false);

    }

  }



  
async function refreshLearningIntelligenceAfterQuiz(
  accessToken: string
): Promise<void> {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

  if (!apiBaseUrl) {
    throw new Error("Backend URL is missing.");
  }

  const baseUrl = apiBaseUrl.replace(/\/+$/, "");

  const endpoints = [
    "/learning-intelligence/mastery/refresh",
    "/learning-intelligence/misconceptions/analyze",
    "/learning-intelligence/revision/generate",
  ];

  try {
    // Run sequentially because each stage uses data
    // produced by the previous stage.
    for (const endpoint of endpoints) {
      const response = await fetch(
        `${baseUrl}${endpoint}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      let result: { detail?: string; message?: string } = {};

      try {
        result = await response.json();
      } catch {
        // The response may not contain JSON.
      }

      if (!response.ok) {
        throw new Error(
          result.detail || `Learning update failed: ${endpoint}`
        );
      }
    }
  } finally {
    // Refresh the dashboard even if one operation fails,
    // so it can display any successfully updated records.
    window.dispatchEvent(
      new Event("learning-intelligence-updated")
    );
  }
}


  // Load the latest quiz attempts for the currently logged-in student.

  async function loadQuizHistory() {

    setQuizHistoryLoading(true);

    try {

      const { data, error } = await supabase

        .from("quiz_attempts")

        .select("id, subject_name, score, total_questions, created_at")

        .order("created_at", { ascending: false })

        .limit(20);

      if (error) throw error;

      setQuizHistory(data ?? []);

    } catch (error) {

      setQuizError(

        error instanceof Error ? error.message : "Could not load quiz history."

      );

    } finally {

      setQuizHistoryLoading(false);

    }

  }

  // Log out through Supabase.

  // Load quiz attempts for the Learning Progress Agent.

  async function loadProgressData() {

    setProgressLoading(true);

    setProgressError("");

    try {

      const { data, error } = await supabase

        .from("quiz_attempts")

        .select("id, subject_name, score, total_questions, created_at")

        .order("created_at", { ascending: true });

      if (error) throw error;

      setProgressAttempts((data ?? []) as ProgressAttempt[]);

    } catch (error) {

      setProgressError(error instanceof Error ? error.message : "Could not load learning progress.");

    } finally {

      setProgressLoading(false);

    }

  }

  function calculateSubjectPerformance(): SubjectPerformance[] {

    const grouped = new Map<string, { totalPercentage: number; attempts: number }>();

    for (const attempt of progressAttempts) {

      if (attempt.total_questions <= 0) continue;

      const percentage = (attempt.score / attempt.total_questions) * 100;

      const current = grouped.get(attempt.subject_name) ?? { totalPercentage: 0, attempts: 0 };

      current.totalPercentage += percentage;

      current.attempts += 1;

      grouped.set(attempt.subject_name, current);

    }

    return Array.from(grouped.entries())

      .map(([subject, value]) => ({

        subject,

        attempts: value.attempts,

        average: value.totalPercentage / value.attempts,

      }))

      .sort((a, b) => a.average - b.average);

  }

  function getProgressMetrics() {

    const validAttempts = progressAttempts.filter((attempt) => attempt.total_questions > 0);

    const percentages = validAttempts.map((attempt) => (attempt.score / attempt.total_questions) * 100);

    return {

      totalAttempts: validAttempts.length,

      averagePercentage: percentages.length > 0

        ? percentages.reduce((sum, value) => sum + value, 0) / percentages.length

        : 0,

      bestPercentage: percentages.length > 0 ? Math.max(...percentages) : 0,

      subjectPerformance: calculateSubjectPerformance(),

    };

  }

async function loadTopicEvidence(): Promise<TopicSummaryItem[]> {

  const { data, error } = await supabase

    .from("quiz_attempts")

    .select(

      "id, subject_name, topic_name, incorrect_questions, reviewed_questions, created_at"

    )

    .order("created_at", { ascending: false });

  if (error) throw error;

  const attempts = (data ?? []) as TopicEvidenceAttempt[];

  const grouped = new Map<

    string,

    {

      subject: string;

      topic: string;

      attempts: number;

      incorrect_answers: number;

    }

  >();

  for (const attempt of attempts) {

    const reviewed = Array.isArray(attempt.reviewed_questions)

      ? attempt.reviewed_questions as Record<string, unknown>[]

      : [];

    const incorrect = Array.isArray(attempt.incorrect_questions)

      ? attempt.incorrect_questions as Record<string, unknown>[]

      : [];

    // Prefer reviewed question details so topic names come from

    // the actual generated questions where available.

    const topicNames = new Set<string>();

    for (const question of reviewed) {

      if (

        typeof question.topic_name === "string" &&

        question.topic_name.trim()

      ) {

        topicNames.add(question.topic_name.trim());

      }

    }

    for (const question of incorrect) {

      if (

        typeof question.topic_name === "string" &&

        question.topic_name.trim()

      ) {

        topicNames.add(question.topic_name.trim());

      }

    }

    // Older records may have only a quiz-level topic name.

    if (topicNames.size === 0 && attempt.topic_name?.trim()) {

      topicNames.add(attempt.topic_name.trim());

    }

    // Records without any topic metadata cannot support reliable

    // topic-specific recommendations.

    for (const topic of topicNames) {

      const key = `${attempt.subject_name}::${topic}`;

      const topicIncorrect = incorrect.filter(

        (question) =>

          typeof question.topic_name === "string"

            ? question.topic_name.trim() === topic

            : topicNames.size === 1

      ).length;

      const current = grouped.get(key) ?? {

        subject: attempt.subject_name,

        topic,

        attempts: 0,

        incorrect_answers: 0,

      };

      current.attempts += 1;

      current.incorrect_answers += topicIncorrect;

      grouped.set(key, current);

    }

  }

  return Array.from(grouped.values()).sort((a, b) => {

    const aRate = a.incorrect_answers / Math.max(1, a.attempts);

    const bRate = b.incorrect_answers / Math.max(1, b.attempts);

    return bRate - aRate;

  });

}

  async function loadSyllabusDocuments() {
    setSyllabusDocumentsLoading(true);
    setSyllabusUploadError("");
    try {
      const { data, error } = await supabase
        .from("syllabus_documents")
        .select("id, file_name, status, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setSyllabusDocuments((data || []) as SyllabusDocument[]);
    } catch (error) {
      setSyllabusUploadError(
        error instanceof Error ? error.message : "Could not load syllabus documents."
      );
    } finally {
      setSyllabusDocumentsLoading(false);
    }
  }

  async function uploadSyllabus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSyllabusUploadError("");
    setSyllabusUploadMessage("");
    if (!syllabusFile) {
      setSyllabusUploadError("Choose a PDF or TXT file first.");
      return;
    }

    const lowerName = syllabusFile.name.toLowerCase();
    if (!lowerName.endsWith(".pdf") && !lowerName.endsWith(".txt")) {
      setSyllabusUploadError("Only PDF and TXT files are supported.");
      return;
    }
    if (syllabusFile.size > 10 * 1024 * 1024) {
      setSyllabusUploadError("File size must not exceed 10 MB.");
      return;
    }

    setSyllabusUploadLoading(true);
    try {
      const { data: { session: currentSession }, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!currentSession?.access_token) {
        throw new Error("Your session has expired. Please log in again.");
      }
      const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
      if (!apiBaseUrl) {
        throw new Error("Backend URL is missing. Check VITE_API_BASE_URL in frontend/.env.");
      }

      const formData = new FormData();
      formData.append("file", syllabusFile);
      const response = await fetch(
        `${apiBaseUrl.replace(/\/+$/, "")}/syllabus/process`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${currentSession.access_token}` },
          body: formData,
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Could not upload syllabus.");

      setSyllabusUploadMessage(
        `Processed ${result.file_name}: ${result.pages_extracted} page(s), ${result.chunks_created} text chunk(s).`
      );
      setSyllabusFile(null);
      const fileInput = document.getElementById("syllabus-file-input") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      await loadSyllabusDocuments();
      if (result.document_id) setSelectedSyllabusId(result.document_id);
    } catch (error) {
      setSyllabusUploadError(
        error instanceof Error ? error.message : "Could not upload syllabus."
      );
    } finally {
      setSyllabusUploadLoading(false);
    }
  }

  async function askSyllabusQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSyllabusAskError("");
    setSyllabusAnswer("");
    setSyllabusSources([]);
    if (syllabusQuestion.trim().length < 3) {
      setSyllabusAskError("Enter a question containing at least 3 characters.");
      return;
    }

    setSyllabusAskLoading(true);
    try {
      const { data: { session: currentSession }, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!currentSession?.access_token) {
        throw new Error("Your session has expired. Please log in again.");
      }
      const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
      if (!apiBaseUrl) {
        throw new Error("Backend URL is missing. Check VITE_API_BASE_URL in frontend/.env.");
      }

      const body: { question: string; document_id?: string } = {
        question: syllabusQuestion.trim(),
      };
      if (selectedSyllabusId) body.document_id = selectedSyllabusId;

      const response = await fetch(
        `${apiBaseUrl.replace(/\/+$/, "")}/syllabus/ask`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${currentSession.access_token}`,
          },
          body: JSON.stringify(body),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Could not answer from syllabus.");
      setSyllabusAnswer(result.answer || "No answer was returned.");
      setSyllabusSources(Array.isArray(result.sources) ? result.sources : []);
    } catch (error) {
      setSyllabusAskError(
        error instanceof Error ? error.message : "Could not answer from syllabus."
      );
    } finally {
      setSyllabusAskLoading(false);
    }
  }

  async function requestTopicRecommendations() {
    setTopicRecommendationLoading(true);
    setTopicRecommendationError("");
    setTopicRecommendations("");

    try {
      const {
        data: { session: currentSession },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) throw sessionError;
      if (!currentSession?.access_token) {
        throw new Error("Your session has expired. Please log in again.");
      }

      const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
      if (!apiBaseUrl) {
        throw new Error("Backend URL is missing. Check VITE_API_BASE_URL in frontend/.env.");
      }

      const summary = await loadTopicEvidence();
      setTopicSummary(summary);

      if (summary.length === 0) {
        throw new Error("No topic details were found. Complete a quiz with saved topic information first.");
      }

      const response = await fetch(
        `${apiBaseUrl.replace(/\/+$/, "")}/progress/topic-recommendations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${currentSession.access_token}`,
          },
          body: JSON.stringify({ topic_summary: summary }),
        }
      );

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || "Could not generate topic recommendations.");
      }

      setTopicRecommendations(result.recommendation || "No recommendations were returned.");
    } catch (error) {
      setTopicRecommendationError(
        error instanceof Error ? error.message : "Could not load topic recommendations."
      );
    } finally {
      setTopicRecommendationLoading(false);
    }
  }

  async function requestProgressRecommendations() {

    setRecommendationLoading(true);

    setProgressError("");

    setProgressRecommendation("");

    try {

      const {

        data: { session: currentSession },

        error: sessionError,

      } = await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      if (!currentSession?.access_token) throw new Error("Your session has expired. Please log in again.");

      const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

      if (!apiBaseUrl) throw new Error("Backend URL is missing. Add VITE_API_BASE_URL to frontend/.env.");

      const metrics = getProgressMetrics();

      if (metrics.totalAttempts === 0) throw new Error("Complete at least one quiz before requesting recommendations.");

      const recentScores = progressAttempts

        .filter((attempt) => attempt.total_questions > 0)

        .slice(-10)

        .map((attempt) => ({

          subject: attempt.subject_name,

          percentage: Number(((attempt.score / attempt.total_questions) * 100).toFixed(1)),

          date: attempt.created_at,

        }));

      const response = await fetch(`${apiBaseUrl.replace(/\/+$/, "")}/progress/recommendations`, {

        method: "POST",

        headers: {

          "Content-Type": "application/json",

          Authorization: `Bearer ${currentSession.access_token}`,

        },

        body: JSON.stringify({

          total_attempts: metrics.totalAttempts,

          average_percentage: Number(metrics.averagePercentage.toFixed(1)),

          best_percentage: Number(metrics.bestPercentage.toFixed(1)),

          subject_performance: metrics.subjectPerformance.map((item) => ({

            subject: item.subject,

            attempts: item.attempts,

            average_percentage: Number(item.average.toFixed(1)),

          })),

          recent_scores: recentScores,

        }),

      });

      const result = await response.json();

      if (!response.ok) throw new Error(result.detail || "Could not generate recommendations.");

      setProgressRecommendation(result.recommendation);

    } catch (error) {

      setProgressError(error instanceof Error ? error.message : "Could not generate learning recommendations.");

    } finally {

      setRecommendationLoading(false);

    }

  }

  async function logout() {

    const { error } = await supabase.auth.signOut();

    if (error) {

      setMessage(error.message);

      return;

    }

    setMessage("");

    setMode("login");

    setPassword("");

    setTutorQuestion("");

    setTutorAnswer("");

    setTutorError("");

    setHistoryError("");

    setCurrentSavedChatId(null);

    setChatHistory([]);

  }

  function navigateToSection(target: string, key: string) {
    setActiveNav(key);
    setMobileNavOpen(false);
    document.getElementById(target)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  function toggleDashboardSidebar() {
    if (window.matchMedia("(max-width: 900px)").matches) {
      setMobileNavOpen((previous) => !previous);
    } else {
      setSidebarCollapsed((previous) => !previous);
    }
  }

  const currentNavigationLabel = LEARNSMART_NAV
    .flatMap((group) => group.items)
    .find((item) => item.key === activeNav)?.label ?? "Overview";

  // Show loading while checking authentication.

  if (checkingSession) {

    return (

      <main className="page ls-auth-page" data-theme={themeMode}>

        <p>Loading your account...</p>

      </main>

    );

  }

  // Login and registration screen.

  if (!session) {

    return (

      <main className="page ls-auth-page" data-theme={themeMode}>

        <section className="auth-card">

          <div className="brand-icon">✦</div>

          <p className="eyebrow">YOUR PERSONAL LEARNING COMPANION</p>

          <h1>Learn smarter.</h1>

          <p className="subtitle">

            A learning experience that adapts to you.

          </p>

          <div className="tabs">

            <button

              className={mode === "login" ? "tab active" : "tab"}

              onClick={() => {

                setMode("login");

                setMessage("");

              }}

              type="button"

            >

              Login

            </button>

            <button

              className={mode === "register" ? "tab active" : "tab"}

              onClick={() => {

                setMode("register");

                setMessage("");

              }}

              type="button"

            >

              Create account

            </button>

          </div>

          <form onSubmit={handleAuth}>

            <label htmlFor="email">Email address</label>

            <input

              id="email"

              type="email"

              value={email}

              onChange={(event) => setEmail(event.target.value)}

              autoComplete="email"

              placeholder="you@example.com"

              required

            />

            <label htmlFor="password">Password</label>

            <div className="password-field">

              <input

                id="password"

                type={showPassword ? "text" : "password"}

                value={password}

                onChange={(event) => setPassword(event.target.value)}

                autoComplete={

                  mode === "login" ? "current-password" : "new-password"

                }

                minLength={8}

                placeholder="At least 8 characters"

                required

              />

              <button

                className="show-password"

                type="button"

                onClick={() => setShowPassword(!showPassword)}

              >

                {showPassword ? "Hide" : "Show"}

              </button>

            </div>

            <button className="submit-button" disabled={loading}>

              {loading

                ? "Please wait..."

                : mode === "login"

                  ? "Login to your account"

                  : "Create my account"}

            </button>

          </form>

          {message && (

            <p className="message" role="status">

              {message}

            </p>

          )}

          <p className="footer-note">

            Learn at your pace. Improve every day.

          </p>

        </section>

      </main>

    );

  }

  // Main student dashboard.

  return (

    <main
      className={`dashboard-page ls-app-shell ${
        sidebarCollapsed ? "ls-sidebar-collapsed" : ""
      } ${mobileNavOpen ? "ls-mobile-nav-open" : ""}`}
      data-theme={themeMode}
    >
      <aside className="ls-sidebar" aria-label="LearnSmart navigation">
        <div className="ls-sidebar-brand">
          <span className="ls-brand-mark">✦</span>
          <span className="ls-brand-name">LearnSmart</span>
        </div>

        <div className="ls-sidebar-caption">Your learning space</div>

        <nav className="ls-sidebar-nav" aria-label="Main navigation">
          {LEARNSMART_NAV.map((group) => (
            <div className="ls-nav-group" key={group.group}>
              <p className="ls-nav-group-title">{group.group}</p>
              {group.items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  title={item.label}
                  className={
                    activeNav === item.key
                      ? "ls-nav-link active"
                      : "ls-nav-link"
                  }
                  aria-current={activeNav === item.key ? "page" : undefined}
                  onClick={() => navigateToSection(item.target, item.key)}
                >
                  <span className="ls-nav-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="ls-nav-label">{item.label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="ls-sidebar-footer">
          <span className="ls-profile-avatar" aria-hidden="true">
            {(session.user.email || "S").charAt(0).toUpperCase()}
          </span>
          <div className="ls-profile-copy">
            <strong>Student account</strong>
            <span title={session.user.email}>{session.user.email}</span>
          </div>
        </div>
      </aside>

      {mobileNavOpen && (
        <button
          type="button"
          className="ls-sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <div className="ls-main-column">
        <header className="topbar ls-topbar">
          <div className="ls-topbar-left">
            <button
              type="button"
              className="ls-menu-button"
              onClick={toggleDashboardSidebar}
              aria-label="Toggle navigation sidebar"
              aria-expanded={mobileNavOpen || !sidebarCollapsed}
            >
              ☰
            </button>
            <div className="ls-topbar-title">
              <span>LEARNING WORKSPACE</span>
              <strong>{currentNavigationLabel}</strong>
            </div>
          </div>

          <div className="ls-topbar-actions">
            <button
              type="button"
              className="ls-theme-toggle"
              onClick={() =>
                setThemeMode((previous) =>
                  previous === "light" ? "dark" : "light"
                )
              }
              aria-label={
                themeMode === "light"
                  ? "Switch to dark theme"
                  : "Switch to light theme"
              }
            >
              <span aria-hidden="true">
                {themeMode === "light" ? "🌙" : "☀️"}
              </span>
              <span className="ls-theme-text">
                {themeMode === "light" ? "Dark mode" : "Light mode"}
              </span>
            </button>

            <button
              className="logout-button"
              onClick={logout}
              type="button"
            >
              Log out
            </button>
          </div>
        </header>

        <div className="dashboard-content ls-dashboard-content">

        <section className="welcome" id="dashboard-overview">

          <p className="eyebrow">YOUR PERSONAL LEARNING SPACE</p>

          <h1>Welcome back!</h1>

          <p className="subtitle">

            Learn at your own pace. Build your knowledge one topic at a time.

          </p>

          <p className="account-email">{session.user.email}</p>

        </section>

        {message && (

          <p className="message" role="status">

            {message}

          </p>

        )}

        {/* Dashboard feature cards */}

        <section className="feature-grid">

          <article className="feature-card">

            <span className="feature-icon">📚</span>

            <h3>My Subjects</h3>

            <p>Organize the subjects you want to learn.</p>

            <strong>{subjects.length} subjects</strong>

          </article>

          <article className="feature-card">

            <span className="feature-icon">💡</span>

            <h3>AI Tutor</h3>

            <p>Get explanations for difficult concepts.</p>

            <button

              type="button"

              className="submit-button"

              onClick={() =>

                document

                  .getElementById("ai-tutor")

                  ?.scrollIntoView({ behavior: "smooth" })

              }

            >

              Ask a question

            </button>

          </article>

          <article className="feature-card">

            <span className="feature-icon">✍️</span>

            <h3>Practice Quiz</h3>

            <p>Test your understanding of each topic.</p>

            <button

              type="button"

              className="submit-button"

              onClick={() =>

                document

                  .getElementById("practice-quiz")

                  ?.scrollIntoView({ behavior: "smooth" })

              }

            >

              Start a quiz

            </button>

          </article>

          <article className="feature-card">

            <span className="feature-icon">📈</span>

            <h3>Learning Progress</h3>

            <p>Track your results and identify topics to revise.</p>

            <button

              type="button"

              className="submit-button"

              onClick={() =>

                document

                  .getElementById("learning-progress")

                  ?.scrollIntoView({ behavior: "smooth" })

              }

            >

              View my progress

            </button>

          </article>

        </section>

        {/* AI Tutor */}

        <section className="tutor-panel" id="ai-tutor">

          <div className="tutor-heading">

            <span className="tutor-icon">✦</span>

            <div>

              <h2>AI Doubt Clarification Agent</h2>

              <p>

                Ask a question and receive a step-by-step explanation.

              </p>

            </div>

          </div>

          <form className="tutor-form" onSubmit={askTutor}>

            <label htmlFor="tutor-question">Your question</label>

            <textarea

              id="tutor-question"

              value={tutorQuestion}

              onChange={(event) => setTutorQuestion(event.target.value)}

              placeholder="Example: Explain recursion in Python with a simple example."

              rows={4}

              minLength={3}

              maxLength={2000}

              disabled={tutorLoading}

              required

            />

            <button

              className="submit-button"

              type="submit"

              disabled={tutorLoading}

            >

              {tutorLoading ? "Thinking..." : "Ask AI Tutor"}

            </button>

          </form>

          {tutorError && (

            <p className="tutor-error" role="alert">

              {tutorError}

            </p>

          )}

          {tutorLoading && (

            <p className="tutor-status" aria-live="polite">

              Preparing your explanation. This may take a few seconds...

            </p>

          )}

          {tutorAnswer && (

            <article className="tutor-answer">

              <h3>✦ AI Tutor&apos;s Answer</h3>

              <ReactMarkdown>{tutorAnswer}</ReactMarkdown>

            </article>

          )}

          {/* Previous conversations */}

          <section className="chat-history">

            <div className="history-heading">

              <div>

                <h3>Previous Conversations</h3>

                <p>Revisit your saved questions and answers.</p>

              </div>

              <button

                type="button"

                className="history-refresh"

                onClick={() => void loadChatHistory()}

                disabled={historyLoading}

              >

                {historyLoading ? "Loading..." : "Refresh"}

              </button>

            </div>

            {historyError && (

              <p className="tutor-error" role="alert">

                {historyError}

              </p>

            )}

            {historyLoading && chatHistory.length === 0 ? (

              <p>Loading your previous conversations...</p>

            ) : chatHistory.filter(

                (chat) => chat.id !== currentSavedChatId

              ).length === 0 ? (

              <div className="history-empty">

                <p>No previous conversations yet.</p>

                <p>

                  Your questions and answers will appear here after you ask

                  the AI Tutor.

                </p>

              </div>

            ) : (

              <div className="history-list">

                {chatHistory

                  .filter((chat) => chat.id !== currentSavedChatId)

                  .map((chat) => (

                    <article className="history-item" key={chat.id}>

                      <div className="history-item-top">

                        <p className="history-date">

                          {new Date(chat.created_at).toLocaleString()}

                        </p>

                        <button

                          type="button"

                          className="history-delete"

                          onClick={() => void deleteChat(chat.id)}

                          disabled={deletingChatId === chat.id}

                        >

                          {deletingChatId === chat.id

                            ? "Deleting..."

                            : "Delete"}

                        </button>

                      </div>

                      <h4>Your question</h4>

                      <p className="history-question">{chat.question}</p>

                      <details>

                        <summary>View AI answer</summary>

                        <div className="history-answer">

                          <ReactMarkdown>{chat.answer}</ReactMarkdown>

                        </div>

                      </details>

                    </article>

                  ))}

              </div>

            )}

          </section>

        </section>

        {/* Practice Quiz Agent */}

        <section className="quiz-panel" id="practice-quiz">

          <div className="quiz-heading">

            <span className="tutor-icon">✍️</span>

            <div>

              <h2>Practice Quiz Agent</h2>

              <p>Practice a subject, check your score, and learn from mistakes.</p>

            </div>

          </div>

          <form className="quiz-setup" onSubmit={generatePracticeQuiz}>

            <label htmlFor="quiz-subject">Choose a subject</label>

            <select

              id="quiz-subject"

              value={quizSubject}

              onChange={(event) => setQuizSubject(event.target.value)}

              disabled={quizLoading}

            >

              <option value="Python">Python</option>

              <option value="Data Structures and Algorithms">Data Structures and Algorithms</option>

              <option value="DBMS">DBMS</option>

              <option value="Computer Networks">Computer Networks</option>

              <option value="Java Programming">Java Programming</option>

              <option value="Operating Systems">Operating Systems</option>

            </select>

            <label htmlFor="quiz-count">Number of questions</label>

            <select

              id="quiz-count"

              value={quizCount}

              onChange={(event) => setQuizCount(Number(event.target.value))}

              disabled={quizLoading}

            >

              <option value={3}>3 questions</option>

              <option value={5}>5 questions</option>

              <option value={10}>10 questions</option>

            </select>

            <button

              type="submit"

              className="submit-button"

              disabled={quizLoading || quizSubmitting}

            >

              {quizLoading ? "Generating quiz..." : "Generate Quiz"}

            </button>

          </form>

          {quizError && (

            <p className="tutor-error" role="alert">

              {quizError}

            </p>

          )}

          {quizLoading && (

            <p className="tutor-status" aria-live="polite">

              Gemini is preparing your questions. Please wait...

            </p>

          )}

          {generatedQuiz && !quizResult && (

            <div className="quiz-questions">

              <h3>{generatedQuiz.subject} Quiz</h3>

              <p>

                Answer all {generatedQuiz.questions.length} questions, then submit your answers.

              </p>

              {generatedQuiz.questions.map((question, index) => (

                <fieldset className="quiz-question" key={question.id}>

                  <legend>

                    {index + 1}. {question.question}

                  </legend>

                  {question.options.map((option) => (

                    <label className="quiz-option" key={option.id}>

                      <input

                        type="radio"

                        name={`quiz-question-${question.id}`}

                        value={option.id}

                        checked={quizAnswers[String(question.id)] === option.id}

                        onChange={() =>

                          setQuizAnswers((previous) => ({

                            ...previous,

                            [String(question.id)]: option.id,

                          }))

                        }

                      />

                      <span>

                        <strong>{option.id}.</strong> {option.text}

                      </span>

                    </label>

                  ))}

                </fieldset>

              ))}

              <button

                type="button"

                className="submit-button"

                onClick={() => void submitPracticeQuiz()}

                disabled={quizSubmitting}

              >

                {quizSubmitting ? "Checking answers..." : "Submit Quiz"}

              </button>

            </div>

          )}

          {quizResult && (

            <div className="quiz-result">

              <h3>Quiz Results</h3>

              <p className="quiz-score">

                {quizResult.score} / {quizResult.total_questions}

              </p>

              <p>

                Your score: <strong>{quizResult.percentage}%</strong>

              </p>

              <div className="quiz-review">

                <h4>Review your answers</h4>

                {quizResult.reviewed_questions.map((question, index) => (

                  <article className="quiz-review-item" key={question.id}>

                    <h4>

                      {index + 1}. {question.question}

                    </h4>

                    <p>

                      Your answer:{" "}

                      <strong>{question.selected_answer || "Not answered"}</strong>

                    </p>

                    <p>

                      Correct answer: <strong>{question.correct_answer}</strong>

                    </p>

                    <p className={question.is_correct ? "quiz-correct" : "quiz-incorrect"}>

                      {question.is_correct ? "Correct" : "Incorrect"}

                    </p>

                    <p>{question.explanation}</p>

                  </article>

                ))}

              </div>

              <button

                type="button"

                className="submit-button"

                onClick={() => {

                  setGeneratedQuiz(null);

                  setQuizAnswers({});

                  setQuizResult(null);

                  setQuizError("");

                }}

              >

                Try Another Quiz

              </button>

            </div>

          )}

          <div className="quiz-history">

            <div className="history-heading">

              <div>

                <h3>Previous Quiz Attempts</h3>

                <p>Your saved scores and practice history.</p>

              </div>

              <button

                type="button"

                className="history-refresh"

                onClick={() => void loadQuizHistory()}

                disabled={quizHistoryLoading}

              >

                {quizHistoryLoading ? "Loading..." : "Refresh"}

              </button>

            </div>

            {quizHistoryLoading && quizHistory.length === 0 ? (

              <p>Loading quiz history...</p>

            ) : quizHistory.length === 0 ? (

              <div className="history-empty">

                <p>No quiz attempts yet.</p>

                <p>Complete your first quiz to see your scores here.</p>

              </div>

            ) : (

              <div className="history-list">

                {quizHistory.map((attempt) => (

                  <article className="history-item" key={attempt.id}>

                    <p className="history-date">

                      {new Date(attempt.created_at).toLocaleString()}

                    </p>

                    <h4>{attempt.subject_name}</h4>

                    <p>

                      Score:{" "}

                      <strong>

                        {attempt.score} / {attempt.total_questions}

                      </strong>

                    </p>

                    <p>

                      Percentage:{" "}

                      <strong>

                        {Math.round((attempt.score / attempt.total_questions) * 100)}%

                      </strong>

                    </p>

                  </article>

                ))}

              </div>

            )}

          </div>

        </section>

        {/* Learning Progress Agent */}

        <section className="progress-panel" id="learning-progress">

          <div className="progress-heading">

            <span className="tutor-icon">📈</span>

            <div>

              <h2>Learning Progress Agent</h2>

              <p>Understand your performance and decide what to practise next.</p>

            </div>

          </div>

          {progressError && <p className="tutor-error" role="alert">{progressError}</p>}

          {progressLoading ? (

            <p>Loading your learning progress...</p>

          ) : progressAttempts.filter((attempt) => attempt.total_questions > 0).length === 0 ? (

            <div className="history-empty">

              <h3>Your learning journey starts here</h3>

              <p>Complete a practice quiz to unlock your performance analytics and personalized study recommendations.</p>

            </div>

          ) : (

            <>

              {(() => {

                const metrics = getProgressMetrics();

                return (

                  <>

                    <div className="progress-metrics">

                      <article className="progress-metric-card"><span>Total quiz attempts</span><strong>{metrics.totalAttempts}</strong></article>

                      <article className="progress-metric-card"><span>Average score</span><strong>{metrics.averagePercentage.toFixed(1)}%</strong></article>

                      <article className="progress-metric-card"><span>Best score</span><strong>{metrics.bestPercentage.toFixed(1)}%</strong></article>

                      <article className="progress-metric-card"><span>Subjects practised</span><strong>{metrics.subjectPerformance.length}</strong></article>

                    </div>

                    <div className="progress-subsection">

                      <h3>Subject-wise performance</h3>

                      <p>Average score across your attempts for each subject.</p>

                      {metrics.subjectPerformance.slice().sort((a, b) => b.average - a.average).map((item) => (

                        <div className="subject-progress" key={item.subject}>

                          <div className="subject-progress-label">

                            <strong>{item.subject}</strong>

                            <span>{item.average.toFixed(1)}% · {item.attempts} {item.attempts === 1 ? "attempt" : "attempts"}</span>

                          </div>

                          <div className="progress-track">

                            <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, item.average))}%` }} />

                          </div>

                        </div>

                      ))}

                    </div>

                    <div className="progress-subsection">

                      <h3>Recent score trend</h3>

                      <p>Each bar represents a recent quiz percentage, oldest first.</p>

                      <div className="score-trend">

                        {progressAttempts.filter((attempt) => attempt.total_questions > 0).slice(-10).map((attempt) => {

                          const percentage = (attempt.score / attempt.total_questions) * 100;

                          return (

                            <div className="trend-item" key={attempt.id} title={`${attempt.subject_name}: ${percentage.toFixed(1)}%`}>

                              <div className="trend-bar-area"><div className="trend-bar" style={{ height: `${Math.max(3, percentage)}%` }} /></div>

                              <strong>{percentage.toFixed(0)}%</strong>

                              <span>{new Date(attempt.created_at).toLocaleDateString(undefined, { day: "2-digit", month: "short" })}</span>

                            </div>

                          );

                        })}

                      </div>

                    </div>

                    <div className="recommendation-section">

                      <h3>Personalized study recommendations</h3>

                      <p>Ask Gemini to suggest what to practise next based on your saved quiz results.</p>

                      <button type="button" className="submit-button" onClick={() => void requestProgressRecommendations()} disabled={recommendationLoading}>

                        {recommendationLoading ? "Analyzing your progress..." : "Get Study Recommendations"}

                      </button>

                      {recommendationLoading && <p className="tutor-status" aria-live="polite">Reviewing your quiz performance...</p>}

                      {progressRecommendation && <article className="progress-recommendation"><ReactMarkdown>{progressRecommendation}</ReactMarkdown></article>}

                    </div>

                    <div className="topic-recommendation-panel">
                      <div className="topic-recommendation-heading">
                        <span className="tutor-icon">🎯</span>
                        <div>
                          <h3>Topics to Practise Next</h3>
                          <p>Use your saved quiz answers to identify concepts to revise.</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="submit-button"
                        onClick={() => void requestTopicRecommendations()}
                        disabled={topicRecommendationLoading}
                      >
                        {topicRecommendationLoading
                          ? "Analyzing your quiz answers..."
                          : "Find Topics to Practise"}
                      </button>

                      {topicRecommendationError && (
                        <p className="tutor-error" role="alert">{topicRecommendationError}</p>
                      )}

                      {topicRecommendationLoading && (
                        <p className="tutor-status" aria-live="polite">
                          Reviewing your saved quiz results and identifying topics...
                        </p>
                      )}

                      {topicSummary.length > 0 && (
                        <div className="topic-evidence-list">
                          <h4>Topics found in your quiz history</h4>
                          {topicSummary.slice(0, 8).map((item) => (
                            <article className="topic-evidence-item" key={`${item.subject}::${item.topic}`}>
                              <div>
                                <strong>{item.topic}</strong>
                                <p>{item.subject}</p>
                              </div>
                              <div className="topic-evidence-stats">
                                <span>{item.incorrect_answers} incorrect</span>
                                <span>{item.attempts} {item.attempts === 1 ? "attempt" : "attempts"}</span>
                              </div>
                            </article>
                          ))}
                        </div>
                      )}

                      {topicRecommendations && (
                        <article className="progress-recommendation topic-ai-response">
                          <ReactMarkdown>{topicRecommendations}</ReactMarkdown>
                        </article>
                      )}
                    </div>

                    <button type="button" className="history-refresh" onClick={() => void loadProgressData()} disabled={progressLoading}>Refresh Progress</button>

                  </>

                );

              })()}

            </>

          )}

        </section>


        {/* AI Learning Intelligence Dashboard */}
         <LearningIntelligencePanel />


        {/* Syllabus-Aware Learning Agent */}
        <section className="syllabus-panel" id="syllabus-agent">
          <div className="syllabus-heading">
            <span className="tutor-icon">📄</span>
            <div>
              <h2>Syllabus-Aware Learning Agent</h2>
              <p>Upload your course notes and ask questions grounded in their content.</p>
            </div>
          </div>

          <div className="syllabus-columns">
            <div className="syllabus-card">
              <h3>Upload syllabus or notes</h3>
              <p className="syllabus-help">Supported formats: PDF and TXT. Maximum size: 10 MB.</p>
              <form className="syllabus-upload-form" onSubmit={uploadSyllabus}>
                <input
                  id="syllabus-file-input"
                  type="file"
                  accept=".pdf,.txt,application/pdf,text/plain"
                  onChange={(event) => setSyllabusFile(event.target.files?.[0] || null)}
                />
                {syllabusFile && <p className="syllabus-file-name">Selected: {syllabusFile.name}</p>}
                <button className="submit-button" type="submit" disabled={syllabusUploadLoading}>
                  {syllabusUploadLoading ? "Uploading and processing..." : "Upload and process"}
                </button>
              </form>
              {syllabusUploadMessage && <p className="syllabus-success" role="status">{syllabusUploadMessage}</p>}
              {syllabusUploadError && <p className="tutor-error" role="alert">{syllabusUploadError}</p>}
            </div>

            <div className="syllabus-card">
              <div className="syllabus-documents-heading">
                <h3>My syllabus documents</h3>
                <button type="button" className="history-refresh" onClick={() => void loadSyllabusDocuments()} disabled={syllabusDocumentsLoading}>
                  {syllabusDocumentsLoading ? "Refreshing..." : "Refresh"}
                </button>
              </div>
              {syllabusDocumentsLoading ? (
                <p>Loading your documents...</p>
              ) : syllabusDocuments.length === 0 ? (
                <p className="syllabus-help">No documents found yet. Upload a PDF or TXT file to get started.</p>
              ) : (
                <div className="syllabus-document-list">
                  {syllabusDocuments.map((document) => (
                    <label className={`syllabus-document-option${selectedSyllabusId === document.id ? " selected" : ""}`} key={document.id}>
                      <input
                        type="radio"
                        name="selected-syllabus"
                        value={document.id}
                        checked={selectedSyllabusId === document.id}
                        onChange={() => setSelectedSyllabusId(document.id)}
                        disabled={document.status !== "ready"}
                      />
                      <span className="syllabus-document-info">
                        <strong>{document.file_name}</strong>
                        <small>{document.status} · {new Date(document.created_at).toLocaleDateString()}</small>
                      </span>
                    </label>
                  ))}
                  <button type="button" className="syllabus-all-documents" onClick={() => setSelectedSyllabusId("")}>
                    Search across all ready documents
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="syllabus-card syllabus-question-card">
            <h3>Ask my syllabus</h3>
            <p className="syllabus-help">Choose a document above, or search across all your ready documents.</p>
            <form className="syllabus-question-form" onSubmit={askSyllabusQuestion}>
              <textarea
                value={syllabusQuestion}
                onChange={(event) => setSyllabusQuestion(event.target.value)}
                placeholder="Example: Explain strings in Python based on my notes..."
                rows={3}
                minLength={3}
                maxLength={2000}
                required
              />
              <button className="submit-button" type="submit" disabled={syllabusAskLoading}>
                {syllabusAskLoading ? "Searching notes and generating answer..." : "Ask from my syllabus"}
              </button>
            </form>
            {syllabusAskError && <p className="tutor-error" role="alert">{syllabusAskError}</p>}
            {syllabusAnswer && (
              <article className="syllabus-answer" aria-live="polite">
                <h4>AI answer</h4>
                <div className="syllabus-answer-content"><ReactMarkdown>{syllabusAnswer}</ReactMarkdown></div>
                {syllabusSources.length > 0 && (
                  <div className="syllabus-source-list">
                    <h4>Retrieved sources</h4>
                    {syllabusSources.map((source, index) => (
                      <div className="syllabus-source-item" key={`${source.file_name}-${source.chunk_index}-${index}`}>
                        <strong>{source.file_name}</strong>
                        <span>{source.page_number == null ? "Text file" : `Page ${source.page_number}`} · Chunk {source.chunk_index}</span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )}
          </div>
        </section>

        {/* Existing subject management */}

        <section className="subjects-section" id="my-subjects">

          <div className="section-heading">

            <div>

              <h2>My Subjects</h2>

              <p>Add the subjects you are currently studying.</p>

            </div>

          </div>

          <form className="subject-form" onSubmit={addSubject}>

            <input

              aria-label="Subject name"

              placeholder="Subject name (e.g. Python)"

              value={subjectName}

              onChange={(event) => setSubjectName(event.target.value)}

              required

            />

            <input

              aria-label="Subject description"

              placeholder="Description (optional)"

              value={subjectDescription}

              onChange={(event) => setSubjectDescription(event.target.value)}

            />

            <button className="submit-button" disabled={loading}>

              {loading ? "Saving..." : "Add subject"}

            </button>

          </form>

          {subjectsLoading ? (

            <p>Loading subjects...</p>

          ) : subjects.length === 0 ? (

            <div className="empty-state">

              <span className="feature-icon">📖</span>

              <h3>No subjects yet</h3>

              <p>Add Python, DSA, DBMS, or another subject to get started.</p>

            </div>

          ) : (

            <div className="subjects-grid">

              {subjects.map((subject) => (

                <article className="subject-card" key={subject.id}>

                  <span className="subject-symbol">📘</span>

                  <h3>{subject.name}</h3>

                  <p>

                    {subject.description || "Ready for your next lesson."}

                  </p>

                </article>

              ))}

            </div>

          )}

        </section>

        </div> {/* dashboard-content */}
      </div> {/* ls-main-column */}
    </main>
  );
}

export default App;
