from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ConfigDict
from threading import Lock

from .ai_service import generate_answer, MODEL_NAME, PROVIDER

router = APIRouter(
    prefix="/v1/ai",
    tags=["AI Assistant"]
)

generation_lock = Lock()


class AIRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    question: str = Field(min_length=3, max_length=2000)


@router.post("/ask")
def ask_ai(request: AIRequest):

    if not generation_lock.acquire(blocking=False):
        raise HTTPException(
            status_code=429,
            detail="AI is busy. Please try again."
        )

    try:
        answer = generate_answer(request.question)

        return {
            "question": request.question,
            "answer": answer,
            "model": MODEL_NAME,
            "provider": PROVIDER,
            "evidence_verified": False
        }

    except (OSError, ValueError, KeyError, IndexError) as error:
        raise HTTPException(
            status_code=503,
            detail="AI generation unavailable. Check the configured provider."
        ) from error

    finally:
        generation_lock.release()
