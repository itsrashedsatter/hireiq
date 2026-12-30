from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional, Any
from scorer import evaluate_match

app = FastAPI(
    title="HireIQ AI Job-Match Service",
    description="TF-IDF cosine similarity & weighted scoring microservice for Feature F5",
    version="1.0.0"
)


class JobSkillItem(BaseModel):
    skill_name: str
    weight: int = 3


class JobPayload(BaseModel):
    title: str = ""
    department: str = ""
    experience_level: str = "Mid Level"
    description: str = ""
    skills: List[JobSkillItem] = []


class CandidatePayload(BaseModel):
    resume_text: str = ""
    skills: List[str] = []
    experience_years: float = 0.0
    education: str = ""


class MatchRequest(BaseModel):
    job: JobPayload
    candidate: CandidatePayload


@app.get("/health")
def health():
    return {"status": "online", "service": "HireIQ Python AI Service (F5)"}


@app.post("/match")
def match_candidate(req: MatchRequest):
    return evaluate_match(req.model_dump())
