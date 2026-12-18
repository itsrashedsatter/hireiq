import json
import re
import sys
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

EDUCATION_RANKS = {
    'phd': 100,
    'doctorate': 100,
    'master': 90,
    'msc': 90,
    'mba': 88,
    'bachelor': 80,
    'bsc': 80,
    'btech': 80,
    'diploma': 60,
    'associate': 60,
    'high school': 40,
}

EXPERIENCE_TARGET_YEARS = {
    'entry level': 1.0,
    'mid level': 3.0,
    'senior level': 5.0,
    'lead / manager': 7.0,
    'executive': 10.0,
}

STOP_WORDS = {
    'and', 'or', 'the', 'with', 'for', 'basics', 'architecture', 'systems',
    'information', 'extraction', 'management', 'testing', 'pipelines', 'core'
}


def normalize_text(text: str) -> str:
    return re.sub(r'\s+', ' ', (text or '').lower()).strip()


def extract_skill_tokens(skill_name: str):
    """Break compound F2 skill names like 'Node.js & Express' into searchable sub-phrases."""
    raw = (skill_name or '').lower()
    # Split on separators like /, &, ,, (), -
    parts = re.split(r'[/&,()]+', raw)
    tokens = []
    for p in parts:
        cleaned = p.strip()
        if cleaned and cleaned not in STOP_WORDS and len(cleaned) >= 2:
            tokens.append(cleaned)
    return tokens if tokens else [raw.strip()]


def skill_matches_candidate(skill_name: str, candidate_skills_lower, resume_lower: str) -> bool:
    full = normalize_text(skill_name)
    if any(full == cs or full in cs or cs in full for cs in candidate_skills_lower if cs):
        return True

    tokens = extract_skill_tokens(skill_name)
    for tok in tokens:
        # Match against structured parsed skills
        if any(tok == cs or tok in cs or cs in tok for cs in candidate_skills_lower if cs):
            return True
        # Match whole-token / boundary occurrence in full resume text
        pattern = r'(?<![a-z0-9])' + re.escape(tok) + r'(?![a-z0-9])'
        if re.search(pattern, resume_lower):
            return True
    return False


def compute_tfidf_cosine(job_text: str, resume_text: str) -> float:
    doc1 = normalize_text(job_text)
    doc2 = normalize_text(resume_text)
    if not doc1 or not doc2:
        return 0.0
    vectorizer = TfidfVectorizer(stop_words='english', ngram_range=(1, 2))
    matrix = vectorizer.fit_transform([doc1, doc2])
    sim = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
    return round(max(0.0, min(100.0, sim * 100.0)), 1)


def compute_experience_score(candidate_years: float, experience_level: str) -> float:
    target = EXPERIENCE_TARGET_YEARS.get((experience_level or 'mid level').lower().strip(), 3.0)
    years = max(0.0, float(candidate_years or 0.0))
    if target <= 0:
        return 100.0
    ratio = min(1.0, years / target)
    return round(ratio * 100.0, 1)


def compute_education_score(education_text: str) -> float:
    edu = normalize_text(education_text)
    if not edu:
        return 50.0
    for key, val in EDUCATION_RANKS.items():
        if key in edu:
            return float(val)
    return 65.0


def evaluate_match(payload: dict) -> dict:
    job = payload.get('job', {})
    candidate = payload.get('candidate', {})

    job_skills = job.get('skills', []) or []
    job_text_parts = [
        job.get('title', ''),
        job.get('department', ''),
        job.get('experience_level', ''),
        job.get('description', ''),
        ' '.join(s.get('skill_name', '') for s in job_skills)
    ]
    job_text = ' '.join(p for p in job_text_parts if p)

    candidate_skills = [str(s).strip() for s in (candidate.get('skills', []) or []) if str(s).strip()]
    candidate_skills_lower = [s.lower() for s in candidate_skills]
    resume_text = ' '.join([
        candidate.get('resume_text', ''),
        ' '.join(candidate_skills),
        candidate.get('education', '')
    ]).strip()
    resume_lower = normalize_text(resume_text)

    matched_skills = []
    missing_skills = []
    total_weight = 0
    matched_weight = 0

    for s in job_skills:
        name = str(s.get('skill_name', '')).strip()
        if not name:
            continue
        weight = int(s.get('weight', 3) or 3)
        weight = max(1, min(5, weight))
        total_weight += weight

        if skill_matches_candidate(name, candidate_skills_lower, resume_lower):
            matched_weight += weight
            matched_skills.append({'skill_name': name, 'weight': weight})
        else:
            missing_skills.append({'skill_name': name, 'weight': weight})

    weighted_skill_score = round((matched_weight / total_weight) * 100.0, 1) if total_weight > 0 else 100.0
    tfidf_similarity = compute_tfidf_cosine(job_text, resume_text)
    experience_score = compute_experience_score(candidate.get('experience_years', 0), job.get('experience_level', 'Mid Level'))
    education_score = compute_education_score(candidate.get('education', ''))

    # Custom weighted formula: Skills 50% + TF-IDF Cosine 20% + Experience 20% + Education 10%
    final_score = round(
        (0.50 * weighted_skill_score)
        + (0.20 * tfidf_similarity)
        + (0.20 * experience_score)
        + (0.10 * education_score),
        1
    )
    final_score = max(0.0, min(100.0, final_score))

    return {
        'score': final_score,
        'tfidf_similarity': tfidf_similarity,
        'weighted_skill_score': weighted_skill_score,
        'experience_score': experience_score,
        'education_score': education_score,
        'matched_skills': matched_skills,
        'missing_skills': missing_skills,
        'matched_weight': matched_weight,
        'total_weight': total_weight,
        'formula': '0.50*WeightedSkills + 0.20*TFIDF_Cosine + 0.20*Experience + 0.10*Education',
        'engine': 'python-sklearn-tfidf'
    }


if __name__ == '__main__':
    raw_input = sys.stdin.read()
    data = json.loads(raw_input)
    result = evaluate_match(data)
    print(json.dumps(result))
