import io


import os
from uuid import uuid4

from embedding_service import (
    generate_embedding,
    generate_query_embedding,
)
from fastapi import UploadFile, File, Header
from supabase import create_client, ClientOptions
from syllabus_service import extract_pages, split_into_chunks
from topic_mastery_service import sync_topic_mastery

from syllabus_qa_service import find_relevant_chunks, answer_from_syllabus
from misconception_service import (
    prepare_pending_evidence,
    analyze_misconception_batch,
)

from revision_planner_service import (
    build_revision_tasks,
    save_revision_tasks,
)

import json
from typing import Literal

from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from topic_recommendation_service import generate_topic_recommendations
from database import supabase

app = FastAPI(
    title="Intelligent Educational Learning Assistant",
    description="AI-powered learning assistant for college students",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://YOUR-VERCEL-DOMAIN.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -------------------------
# Request models
# -------------------------

class AuthRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class TutorQuestion(BaseModel):
    question: str = Field(min_length=3, max_length=2000)


# -------------------------
# Home and health endpoints
# -------------------------

@app.get("/")
def home():
    return {
        "message": "Intelligent Educational Learning Assistant API",
        "status": "running",
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


# -------------------------
# Student registration
# -------------------------

@app.post("/register")
def register(data: AuthRequest):
    try:
        result = supabase.auth.sign_up(
            {
                "email": data.email,
                "password": data.password,
            }
        )

        if result.user is None:
            raise HTTPException(
                status_code=400,
                detail="Registration failed. Please try again.",
            )

        return {
            "message": (
                "Registration successful. Please verify your email if required."
            ),
            "user_id": str(result.user.id),
        }

    except HTTPException:
        raise
    except Exception as e:
        print("REGISTRATION ERROR:", repr(e))
        raise HTTPException(
            status_code=400,
            detail="Registration failed. Check your email and password.",
        )


# -------------------------
# Student login
# -------------------------

@app.post("/login")
def login(data: AuthRequest):
    try:
        result = supabase.auth.sign_in_with_password(
            {
                "email": data.email,
                "password": data.password,
            }
        )

        if result.user is None or result.session is None:
            raise HTTPException(
                status_code=401,
                detail="Login failed. Check your credentials.",
            )

        return {
            "message": "Login successful",
            "user_id": str(result.user.id),
            "access_token": result.session.access_token,
            "token_type": "bearer",
        }

    except HTTPException:
        raise
    except Exception as e:
        print("LOGIN ERROR:", repr(e))
        raise HTTPException(
            status_code=401,
            detail="Login failed. Check your credentials and email verification.",
        )


# -------------------------
# Verify the logged-in student
# -------------------------

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_student(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Please log in and provide your access token.",
        )

    try:
        result = supabase.auth.get_user(credentials.credentials)

        if result.user is None:
            raise HTTPException(
                status_code=401,
                detail="Invalid or expired login session.",
            )

        return result.user

    except HTTPException:
        raise
    except Exception as e:
        print("AUTHENTICATION ERROR:", repr(e))
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired login session.",
        )


# -------------------------
# AI Doubt Clarification Agent
# -------------------------

@app.post("/ask")
def ask_tutor(
    data: TutorQuestion,
    student=Depends(get_current_student),
):
    question = data.question.strip()

    if len(question) < 3:
        raise HTTPException(
            status_code=422,
            detail="Please enter a meaningful question.",
        )

    try:
        # Import here so a Gemini configuration problem
        # does not prevent the API documentation from opening.
        from gemini_service import ask_gemini

        answer = ask_gemini(question)

        if not answer:
            raise RuntimeError("Gemini returned an empty answer.")

        return {
            "answer": answer,
            "student_id": str(student.id),
        }

    except Exception as e:
        # The detailed error appears only in the VS Code terminal.
        print("GEMINI ERROR:", repr(e))

        raise HTTPException(
            status_code=502,
            detail="The AI tutor could not generate an answer. Check the backend terminal.",
        )


# -------------------------
# Practice Quiz Agent
# -------------------------

from typing import Literal
from pydantic import BaseModel, Field
from quiz_service import generate_quiz



class QuizGenerateRequest(BaseModel):
    subject: str = Field(min_length=1, max_length=100)
    question_count: int = Field(default=5, ge=3, le=10)
    topic: str = Field(default="Mixed practice", min_length=1, max_length=100)



class QuizSubmitRequest(BaseModel):
    subject: str = Field(min_length=1, max_length=100)
    questions: list[dict]
    selected_answers: dict[str, Literal["A", "B", "C", "D"]]



@app.post("/quiz/generate")
def create_quiz(
    data: QuizGenerateRequest,
    student=Depends(get_current_student),
):
    try:
        generated = generate_quiz(
            subject=data.subject.strip(),
            question_count=data.question_count,
            topic=data.topic.strip(),
        )

        questions = generated["questions"]

        # Hide correct answers and explanations until submission.
        student_questions = [
            {
                "id": question["id"],
                "topic_name": question["topic_name"],
                "question": question["question"],
                "options": question["options"],
            }
            for question in questions
        ]

        # Prototype workflow: answer keys are still returned separately.
        return {
            "subject": data.subject.strip(),
            "topic_name": generated["topic_name"],
            "questions": student_questions,
            "answer_key": {
                str(question["id"]): question["correct_answer"]
                for question in questions
            },
            "explanations": {
                str(question["id"]): question["explanation"]
                for question in questions
            },
            "student_id": str(student.id),
        }

    except Exception as error:
        print("QUIZ GENERATION ERROR:", repr(error))
        raise HTTPException(
            status_code=502,
            detail="Could not generate the quiz. Please try again.",
        )





@app.post("/quiz/submit")
def submit_quiz(
    data: QuizSubmitRequest,
    student=Depends(get_current_student),
):
    if not data.questions or len(data.questions) > 10:
        raise HTTPException(
            status_code=422,
            detail="Submit a quiz containing 1 to 10 questions.",
        )

    if len(data.selected_answers) > len(data.questions):
        raise HTTPException(
            status_code=422,
            detail="Too many selected answers.",
        )

    score = 0
    reviewed_questions = []
    incorrect_questions = []

    for question in data.questions:
        question_id = str(question.get("id", ""))
        correct_answer = question.get("correct_answer")
        selected_answer = data.selected_answers.get(question_id)

        if correct_answer not in {"A", "B", "C", "D"}:
            raise HTTPException(
                status_code=422,
                detail="A question has an invalid answer key.",
            )

        is_correct = selected_answer == correct_answer

        reviewed = {
            **question,
            "selected_answer": selected_answer,
            "is_correct": is_correct,
        }

        reviewed_questions.append(reviewed)

        if is_correct:
            score += 1
        else:
            incorrect_questions.append(reviewed)

    topic_names = [
        question.get("topic_name")
        for question in data.questions
        if isinstance(question.get("topic_name"), str)
        and question.get("topic_name").strip()
    ]

    topic_name = topic_names[0] if topic_names else "Mixed practice"

    return {
        "message": "Quiz evaluated successfully.",
        "student_id": str(student.id),
        "subject": data.subject.strip(),
        "topic_name": topic_name,
        "score": score,
        "total_questions": len(data.questions),
        "percentage": round(score / len(data.questions) * 100, 2),
        "reviewed_questions": reviewed_questions,
        "incorrect_questions": incorrect_questions,
        "saved": False,
    }





# -------------------------
# Learning Progress Agent
# -------------------------

from pydantic import BaseModel, Field
from progress_service import generate_progress_recommendations


class ProgressRecommendationRequest(BaseModel):
    total_attempts: int = Field(ge=0, le=10000)
    average_percentage: float = Field(ge=0, le=100)
    best_percentage: float = Field(ge=0, le=100)
    subject_performance: list[dict]
    recent_scores: list[dict]


@app.post("/progress/recommendations")
def get_progress_recommendations(
    data: ProgressRecommendationRequest,
    student=Depends(get_current_student),
):
    progress = {
        "total_attempts": data.total_attempts,
        "average_percentage": data.average_percentage,
        "best_percentage": data.best_percentage,
        "subject_performance": data.subject_performance[:20],
        "recent_scores": data.recent_scores[-10:],
    }

    try:
        recommendation = generate_progress_recommendations(progress)

        return {
            "student_id": str(student.id),
            "recommendation": recommendation,
        }

    except Exception as error:
        print("PROGRESS RECOMMENDATION ERROR:", repr(error))
        raise HTTPException(
            status_code=502,
            detail="Could not generate learning recommendations. Please try again.",
        )



class TopicRecommendationRequest(BaseModel):
    topic_summary: list[dict] = Field(max_length=100)


@app.post("/progress/topic-recommendations")
def get_topic_recommendations(
    data: TopicRecommendationRequest,
    student=Depends(get_current_student),
):
    # Ignore empty or malformed topic records.
    cleaned_topics = []

    for item in data.topic_summary:
        subject = item.get("subject")
        topic = item.get("topic")
        attempts = item.get("attempts")
        incorrect = item.get("incorrect_answers")

        if (
            isinstance(subject, str)
            and isinstance(topic, str)
            and isinstance(attempts, int)
            and isinstance(incorrect, int)
            and attempts >= 0
            and incorrect >= 0
        ):
            cleaned_topics.append({
                "subject": subject[:100],
                "topic": topic[:150],
                "attempts": attempts,
                "incorrect_answers": incorrect,
            })

    if not cleaned_topics:
        raise HTTPException(
            status_code=400,
            detail="Complete a quiz with topic information first.",
        )

    try:
        recommendation = generate_topic_recommendations(cleaned_topics)

        return {
            "student_id": str(student.id),
            "recommendation": recommendation,
        }

    except Exception as error:
        print("TOPIC RECOMMENDATION ERROR:", repr(error))
        raise HTTPException(
            status_code=502,
            detail="Could not generate topic recommendations. Please try again.",
        )





# -------------------------
# Syllabus-Aware Learning Agent
# -------------------------

@app.post("/syllabus/process")
async def process_syllabus(
    file: UploadFile = File(...),
    student=Depends(get_current_student),
    authorization: str = Header(...),
):
    # Validate the filename and file type.
    original_filename = file.filename or "document.txt"
    filename = os.path.basename(
        original_filename.replace("\\", "/")
    )

    extension = filename.lower().rsplit(".", 1)[-1]

    if extension not in {"pdf", "txt"}:
        raise HTTPException(
            status_code=400,
            detail="Only PDF and TXT files are supported.",
        )

    # Read at most 10 MB plus one byte.
    file_bytes = await file.read(10 * 1024 * 1024 + 1)
    await file.close()

    if not file_bytes:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty.",
        )

    if len(file_bytes) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="File size must not exceed 10 MB.",
        )

    token = authorization.strip()

    if token.lower().startswith("bearer "):
        token = token[7:].strip()

    if not token:
        raise HTTPException(
            status_code=401,
            detail="A valid access token is required.",
        )

    document_id = str(uuid4())
    storage_path = f"{student.id}/{document_id}/{filename}"
    uploaded_to_storage = False

    try:
        # Extract text and split it into chunks.
        pages = extract_pages(file_bytes, filename)
        chunks = split_into_chunks(pages)

        if not chunks:
            raise ValueError("No readable text was extracted.")

        # Forward the student's JWT to Supabase requests,
        # including Storage requests.
        user_client = create_client(
            os.environ["SUPABASE_URL"],
            os.environ["SUPABASE_KEY"],
            options=ClientOptions(
                headers={
                    "Authorization": f"Bearer {token}"
                }
            ),
        )

        # Upload the original file to the private bucket.
     
        user_client.storage.from_("syllabus-materials").upload(
            storage_path,
            file_bytes,
            {
                "content-type": (
                    "application/pdf"
                    if extension == "pdf"
                    else "text/plain"
                )
            },
        )
        uploaded_to_storage = True

        # Create the document metadata record.
        user_client.table("syllabus_documents").insert({
            "id": document_id,
            "user_id": str(student.id),
            "file_name": filename,
            "storage_path": storage_path,
            "mime_type": (
                "application/pdf"
                if extension == "pdf"
                else "text/plain"
            ),
            "status": "processing",
        }).execute()

        # Generate embeddings and prepare chunk records.
        chunk_rows = []

        for chunk in chunks:
            print(
                f"Generating embedding for chunk "
                f"{chunk['chunk_index']}..."
            )

            embedding = generate_embedding(chunk["content"])

            chunk_rows.append({
                "document_id": document_id,
                "user_id": str(student.id),
                "chunk_index": chunk["chunk_index"],
                "content": chunk["content"],
                "page_number": chunk["page_number"],
                "embedding": embedding,
            })

        # Insert all chunks after their embeddings are generated.
        if chunk_rows:
            user_client.table("syllabus_chunks").insert(
                chunk_rows
            ).execute()

        # Mark processing as complete.
        user_client.table("syllabus_documents").update({
            "status": "ready",
            "error_message": None,
        }).eq(
            "id", document_id
        ).eq(
            "user_id", str(student.id)
        ).execute()

        return {
            "message": "Syllabus processed successfully.",
            "document_id": document_id,
            "file_name": filename,
            "pages_extracted": len(pages),
            "chunks_created": len(chunks),
            "status": "ready",
        }

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )

    except Exception as error:
        print(
            "SYLLABUS PROCESSING ERROR:",
            repr(error),
        )

        # Best-effort cleanup if a later step fails.
        # Never allow cleanup errors to hide the original error.
        try:
            if uploaded_to_storage:
                cleanup_client = create_client(
                    os.environ["SUPABASE_URL"],
                    os.environ["SUPABASE_KEY"],
                    options=ClientOptions(
                        headers={
                            "Authorization": f"Bearer {token}"
                        }
                    ),
                )
                cleanup_client.storage.from_(
                    "syllabus-materials"
                ).remove([storage_path])

                cleanup_client.table(
                    "syllabus_documents"
                ).delete().eq(
                    "id", document_id
                ).eq(
                    "user_id", str(student.id)
                ).execute()
        except Exception as cleanup_error:
            print(
                "SYLLABUS CLEANUP ERROR:",
                repr(cleanup_error),
            )

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not process the syllabus. "
                "Check the backend terminal for details."
            ),
        )






# -------------------------
# Syllabus-Aware Question Answering
# -------------------------

class SyllabusQuestion(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    document_id: str | None = None


@app.post("/syllabus/ask")
def ask_syllabus(
    data: SyllabusQuestion,
    student=Depends(get_current_student),
    authorization: str = Header(...),
):
    question = data.question.strip()

    if len(question) < 3:
        raise HTTPException(
            status_code=422,
            detail="Please enter a meaningful question.",
        )

    token = authorization.strip()

    if token.lower().startswith("bearer "):
        token = token[7:].strip()

    try:
        # Use the logged-in student's JWT so RLS remains active.
        from supabase import ClientOptions

        user_client = create_client(
            os.environ["SUPABASE_URL"],
            os.environ["SUPABASE_KEY"],
            options=ClientOptions(
                headers={"Authorization": f"Bearer {token}"}
            ),
        )

        # Retrieve only this student's ready documents.
        documents_query = (
            user_client.table("syllabus_documents")
            .select("id, file_name")
            .eq("user_id", str(student.id))
            .eq("status", "ready")
        )

        if data.document_id:
            documents_query = documents_query.eq(
                "id", data.document_id
            )

        documents_result = documents_query.execute()
        documents = documents_result.data or []

        if not documents:
            raise HTTPException(
                status_code=404,
                detail=(
                    "No ready syllabus document was found. "
                    "Upload and process a syllabus first."
                ),
            )

        document_names = {
            document["id"]: document["file_name"]
            for document in documents
        }
        document_ids = list(document_names.keys())

        # Fetch chunks belonging only to the selected student's documents.
       
        # Search syllabus chunks using semantic similarity.
        from time import perf_counter

        retrieval_start = perf_counter()

        query_embedding = generate_query_embedding(question)

        # Convert the embedding into a pgvector-compatible string.
        embedding_literal = (
            "[" + ",".join(str(value) for value in query_embedding) + "]"
        )

        # Search only the current student's ready syllabus documents.
        search_result = user_client.rpc(
            "match_syllabus_chunks",
            {
                "query_embedding": embedding_literal,
                "match_count": 5,
                "filter_document_id": data.document_id,
            },
        ).execute()

        relevant_chunks = search_result.data or []

        print(
            f"[Performance] Syllabus vector retrieval: "
            f"{perf_counter() - retrieval_start:.2f} seconds"
        )

        # Fallback for older chunks that do not have embeddings.
        if not relevant_chunks:
            chunks_result = (
                user_client.table("syllabus_chunks")
                .select(
                    "document_id, chunk_index, content, page_number"
                )
                .eq("user_id", str(student.id))
                .in_("document_id", document_ids)
                .order("chunk_index")
                .limit(500)
                .execute()
            )

            stored_chunks = chunks_result.data or []

            chunks = [
                {
                    **chunk,
                    "file_name": document_names[chunk["document_id"]],
                }
                for chunk in stored_chunks
            ]

            if not chunks:
                raise HTTPException(
                    status_code=404,
                    detail="No text chunks were found for this syllabus.",
                )

            relevant_chunks = find_relevant_chunks(
                question,
                chunks,
                max_chunks=5,
            )

        if not relevant_chunks:
            raise HTTPException(
                status_code=404,
                detail="No relevant syllabus content was found.",
            )

        # Generate an answer using the retrieved syllabus content.
        answer = answer_from_syllabus(
            question,
            relevant_chunks,
        )

        # Return the source information for each relevant chunk.
        sources = [
            {
                "file_name": chunk["file_name"],
                "page_number": chunk["page_number"],
                "chunk_index": chunk["chunk_index"],
            }
            for chunk in relevant_chunks
        ]

        return {
            "student_id": str(student.id),
            "question": question,
            "answer": answer,
            "sources": sources,
        }

    except HTTPException:
        raise

    except Exception as error:
        print("SYLLABUS Q&A ERROR:", repr(error))
        raise HTTPException(
            status_code=500,
            detail=(
                "Could not answer from the syllabus. "
                "Check the backend terminal for details."
            ),
        )




@app.post("/learning-intelligence/mastery/refresh")
def refresh_topic_mastery(
    student=Depends(get_current_student),
    authorization: str = Header(...),
):
    from supabase import ClientOptions

    try:
        # Get the logged-in student's access token.
        token = authorization.strip()

        if token.lower().startswith("bearer "):
            token = token[7:].strip()

        if not token:
            raise HTTPException(
                status_code=401,
                detail="Authentication token is missing.",
            )

        # Create a Supabase client using the student's JWT.
        # This keeps Row Level Security active.
        user_client = create_client(
            os.environ["SUPABASE_URL"],
            os.environ["SUPABASE_KEY"],
            options=ClientOptions(
                headers={
                    "Authorization": f"Bearer {token}"
                }
            ),
        )

        # Retrieve all quiz attempts belonging to this student.
        # Pagination avoids relying on one large database response.
        all_attempts = []
        page_size = 500
        offset = 0

        while True:

            result = (
                user_client.table("quiz_attempts")
                .select(
                    "subject_name, topic_name, questions, "
                    "selected_answers, reviewed_questions, created_at"
                )
                .eq("user_id", str(student.id))
                .order("created_at", desc=True)
                .range(offset, offset + page_size - 1)
                .execute()
            )

            page = result.data or []

            all_attempts.extend(page)

            if len(page) < page_size:
                break

            offset += page_size

        if not all_attempts:
            return {
                "message": "No quiz attempts are available yet.",
                "attempts_analyzed": 0,
                "topics_analyzed": 0,
                "mastery": [],
            }

        # Calculate topic-wise mastery and save it.
        mastery_records = sync_topic_mastery(
            user_client=user_client,
            user_id=str(student.id),
            attempts=all_attempts,
        )

        return {
            "message": "Topic mastery calculated successfully.",
            "student_id": str(student.id),
            "attempts_analyzed": len(all_attempts),
            "topics_analyzed": len(mastery_records),
            "mastery": mastery_records,
        }

    except HTTPException:
        raise

    except Exception as error:
        print("TOPIC MASTERY ERROR:", repr(error))

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not calculate topic mastery. "
                "Check the backend terminal for details."
            ),
        )






@app.post("/learning-intelligence/misconceptions/analyze")
def analyze_student_misconceptions(
    student=Depends(get_current_student),
    authorization: str = Header(...),
):
    try:
        # Extract the logged-in student's access token.
        token = authorization.strip()

        if token.lower().startswith("bearer "):
            token = token[7:].strip()

        if not token:
            raise HTTPException(
                status_code=401,
                detail="Authentication token is missing.",
            )

        # Create a user-specific Supabase client.
        # This preserves the student's RLS permissions.
        user_client = create_client(
            os.environ["SUPABASE_URL"],
            os.environ["SUPABASE_KEY"],
            options=ClientOptions(
                headers={
                    "Authorization": f"Bearer {token}"
                }
            ),
        )

        user_id = str(student.id)

        # Retrieve the student's quiz history.
        all_attempts = []
        page_size = 200
        offset = 0

        while True:
            result = (
                user_client.table("quiz_attempts")
                .select(
                    "id, subject_name, topic_name, "
                    "incorrect_questions, reviewed_questions, "
                    "created_at"
                )
                .eq("user_id", user_id)
                .order("created_at", desc=True)
                .range(offset, offset + page_size - 1)
                .execute()
            )

            page = result.data or []
            all_attempts.extend(page)

            if len(page) < page_size:
                break

            offset += page_size

        if not all_attempts:
            return {
                "message": "No quiz attempts were found.",
                "attempts_scanned": 0,
                "questions_analyzed": 0,
                "misconceptions_saved": 0,
                "misconceptions": [],
            }

        # Find the quiz attempts that belong to this student.
        attempt_ids = [
            str(attempt["id"])
            for attempt in all_attempts
            if attempt.get("id") is not None
        ]

        # Read previously analysed questions.
        # This prevents repeated Gemini analysis.
        existing_keys = set()

        for start in range(0, len(attempt_ids), 50):
            attempt_id_batch = attempt_ids[start:start + 50]

            existing_result = (
                user_client.table("student_misconceptions")
                .select(
                    "source_attempt_id, source_question_id"
                )
                .eq("user_id", user_id)
                .in_("source_attempt_id", attempt_id_batch)
                .execute()
            )

            for item in existing_result.data or []:
                existing_keys.add((
                    str(item["source_attempt_id"]),
                    str(item["source_question_id"]),
                ))

        # Prepare only new incorrect-answer evidence.
        pending_evidence = prepare_pending_evidence(
            attempts=all_attempts,
            existing_keys=existing_keys,
            user_id=user_id,
        )

        if not pending_evidence:
            return {
                "message": (
                    "No new incorrect answers need misconception analysis."
                ),
                "attempts_scanned": len(all_attempts),
                "questions_analyzed": 0,
                "misconceptions_saved": 0,
                "misconceptions": [],
            }

        saved_records = []
        batch_size = 8

        # Analyse questions in small batches.
        for start in range(
            0,
            len(pending_evidence),
            batch_size,
        ):
            batch = pending_evidence[
                start:start + batch_size
            ]

            analysed_records = analyze_misconception_batch(
                batch
            )

            if analysed_records:
                # Save each batch immediately.
                # Successfully saved batches will not be repeated
                # if a later batch encounters an error.
                save_result = (
                    user_client.table("student_misconceptions")
                    .upsert(
                        analysed_records,
                        on_conflict=(
                            "user_id,source_attempt_id,"
                            "source_question_id"
                        ),
                    )
                    .execute()
                )

                saved_records.extend(
                    save_result.data or analysed_records
                )

        return {
            "message": (
                "Misconception analysis completed successfully."
            ),
            "student_id": user_id,
            "attempts_scanned": len(all_attempts),
            "questions_analyzed": len(pending_evidence),
            "misconceptions_saved": len(saved_records),
            "misconceptions": saved_records,
        }

    except HTTPException:
        raise

    except Exception as error:
        print(
            "MISCONCEPTION ANALYSIS ERROR:",
            repr(error),
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not analyse student misconceptions. "
                "Check the backend terminal for details."
            ),
        )





@app.post("/learning-intelligence/revision/generate")
def generate_adaptive_revision_plan(
    student=Depends(get_current_student),
    authorization: str = Header(...),
):
    try:
        # Extract logged-in student's token.
        token = authorization.strip()

        if token.lower().startswith("bearer "):
            token = token[7:].strip()

        if not token:
            raise HTTPException(
                status_code=401,
                detail="Authentication token is missing.",
            )

        # Create a user-specific Supabase client.
        from supabase import ClientOptions

        user_client = create_client(
            os.environ["SUPABASE_URL"],
            os.environ["SUPABASE_KEY"],
            options=ClientOptions(
                headers={
                    "Authorization": f"Bearer {token}"
                }
            ),
        )

        user_id = str(student.id)

        # 1. Read topic mastery.
        mastery_result = (
            user_client.table("student_topic_mastery")
            .select(
                "subject_name, topic_name, mastery_score, "
                "evidence_count, confidence_level"
            )
            .eq("user_id", user_id)
            .execute()
        )

        mastery_records = mastery_result.data or []

        if not mastery_records:
            return {
                "message": (
                    "No topic mastery records found. "
                    "Complete a quiz and refresh topic mastery first."
                ),
                "tasks_generated": 0,
                "tasks": [],
            }

        # 2. Read active misconceptions.
        misconception_result = (
            user_client.table("student_misconceptions")
            .select(
                "id, subject_name, topic_name, "
                "misconception_type, description, "
                "confidence_level"
            )
            .eq("user_id", user_id)
            .eq("status", "active")
            .execute()
        )

        active_misconceptions = (
            misconception_result.data or []
        )

        # 3. Find topics that already have pending tasks.
        pending_result = (
            user_client.table("student_revision_tasks")
            .select(
                "subject_name, topic_name, task_type"
            )
            .eq("user_id", user_id)
            .eq("status", "pending")
            .limit(1000)
            .execute()
        )

        pending_tasks = pending_result.data or []

        # 4. Generate the personalized schedule.
        tasks_to_create = build_revision_tasks(
            user_id=user_id,
            mastery_records=mastery_records,
            active_misconceptions=active_misconceptions,
            pending_tasks=pending_tasks,
        )

        if not tasks_to_create:
            return {
                "message": (
                    "No new revision tasks are required. "
                    "The topics may already have pending tasks "
                    "or have sufficient estimated mastery."
                ),
                "topics_analyzed": len(mastery_records),
                "tasks_generated": 0,
                "tasks": [],
            }

        # 5. Store the tasks in Supabase.
        saved_tasks = save_revision_tasks(
            user_client=user_client,
            tasks=tasks_to_create,
        )

        # 6. Return the student's current pending schedule.
        updated_tasks_result = (
            user_client.table("student_revision_tasks")
            .select(
                "id, subject_name, topic_name, task_type, "
                "title, description, reason, scheduled_for, status"
            )
            .eq("user_id", user_id)
            .eq("status", "pending")
            .order("scheduled_for")
            .limit(100)
            .execute()
        )

        return {
            "message": (
                "Adaptive revision plan generated successfully."
            ),
            "student_id": user_id,
            "topics_analyzed": len(mastery_records),
            "new_tasks_generated": len(saved_tasks),
            "tasks": updated_tasks_result.data or [],
        }

    except HTTPException:
        raise

    except Exception as error:
        print(
            "REVISION PLANNER ERROR:",
            repr(error),
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not generate the revision plan. "
                "Check the backend terminal for details."
            ),
        )






class ClearStudentDataRequest(BaseModel):
    confirmation: str


@app.delete("/student-data/clear")
def clear_student_learning_data(
    data: ClearStudentDataRequest,
    student=Depends(get_current_student),
    authorization: str = Header(...),
):
    # Require explicit confirmation.
    if data.confirmation != "DELETE MY LEARNING DATA":
        raise HTTPException(
            status_code=400,
            detail="Confirmation phrase does not match.",
        )

    try:
        token = authorization.strip()

        if token.lower().startswith("bearer "):
            token = token[7:].strip()

        if not token:
            raise HTTPException(
                status_code=401,
                detail="Authentication token is missing.",
            )

        from supabase import ClientOptions

        user_id = str(student.id)

        # Use the logged-in student's JWT to preserve RLS.
        user_client = create_client(
            os.environ["SUPABASE_URL"],
            os.environ["SUPABASE_KEY"],
            options=ClientOptions(
                headers={
                    "Authorization": f"Bearer {token}"
                }
            ),
        )

        # 1. Find this student's stored syllabus file paths.
        documents_result = (
            user_client.table("syllabus_documents")
            .select("storage_path")
            .eq("user_id", user_id)
            .execute()
        )

        storage_paths = [
            item["storage_path"]
            for item in (documents_result.data or [])
            if item.get("storage_path")
        ]

        # 2. Delete original files from private Supabase Storage.
        storage = user_client.storage.from_("syllabus-materials")

        for start in range(0, len(storage_paths), 100):
            batch = storage_paths[start:start + 100]

            storage.remove(batch)

        # 3. Delete records in dependency-safe order.
        tables_to_clear = [
            "student_revision_tasks",
            "student_misconceptions",
            "student_topic_mastery",
            "syllabus_chunks",
            "syllabus_documents",
            "quiz_attempts",
            "tutor_chat_history",
            "subjects",
        ]

        for table_name in tables_to_clear:
            (
                user_client.table(table_name)
                .delete()
                .eq("user_id", user_id)
                .execute()
            )

        return {
            "success": True,
            "message": (
                "Student learning data cleared successfully."
            ),
            "student_id": user_id,
            "storage_files_deleted": len(storage_paths),
            "tables_cleared": tables_to_clear,
            "account_preserved": True,
            "profile_preserved": True,
        }

    except HTTPException:
        raise

    except Exception as error:
        print("STUDENT DATA RESET ERROR:", repr(error))

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not completely clear student data. "
                "Check the backend terminal for details."
            ),
        )






    except Exception as e:
        import traceback

        print("\n========== AI TUTOR ERROR ==========")
        print(repr(e))
        traceback.print_exc()
        print("====================================\n")

        raise HTTPException(
            status_code=502,
            detail="The AI tutor could not generate an answer. Check the backend terminal."
        )