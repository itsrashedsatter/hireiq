const { spawn } = require('child_process');
const path = require('path');
const http = require('http');

const SCORER_SCRIPT = path.join(__dirname, '..', 'ai_service', 'scorer.py');
const FASTAPI_HOST = process.env.AI_SERVICE_HOST || '127.0.0.1';
const FASTAPI_PORT = parseInt(process.env.AI_SERVICE_PORT || '8001', 10);

function callFastApiService(payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: FASTAPI_HOST,
        port: FASTAPI_PORT,
        path: '/match',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: 1500
      },
      (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(data));
            } catch (err) {
              reject(err);
            }
          } else {
            reject(new Error(`FastAPI returned HTTP ${res.statusCode}`));
          }
        });
      }
    );

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('FastAPI request timed out'));
    });
    req.write(body);
    req.end();
  });
}

function runPythonScorer(payload) {
  return new Promise((resolve, reject) => {
    const py = spawn('python', [SCORER_SCRIPT], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';

    py.stdout.on('data', chunk => { stdout += chunk.toString(); });
    py.stderr.on('data', chunk => { stderr += chunk.toString(); });

    py.on('error', reject);
    py.on('close', (code) => {
      if (code === 0 && stdout.trim()) {
        try {
          resolve(JSON.parse(stdout.trim()));
        } catch (err) {
          reject(new Error(`Failed to parse Python scorer output: ${err.message}`));
        }
      } else {
        reject(new Error(`Python scorer exited with code ${code}: ${stderr}`));
      }
    });

    py.stdin.write(JSON.stringify(payload));
    py.stdin.end();
  });
}

function computeJsFallback(payload) {
  const job = payload.job || {};
  const candidate = payload.candidate || {};
  const jobSkills = job.skills || [];

  const candidateSkillsLower = (candidate.skills || []).map(s => String(s).toLowerCase().trim());
  const resumeText = [
    candidate.resume_text || '',
    (candidate.skills || []).join(' '),
    candidate.education || ''
  ].join(' ').toLowerCase();

  const stopWords = new Set(['and', 'or', 'the', 'with', 'for', 'basics', 'architecture', 'systems']);

  const matched_skills = [];
  const missing_skills = [];
  let total_weight = 0;
  let matched_weight = 0;

  for (const s of jobSkills) {
    const name = String(s.skill_name || '').trim();
    if (!name) continue;
    const weight = Math.min(5, Math.max(1, parseInt(s.weight, 10) || 3));
    total_weight += weight;

    const tokens = name.toLowerCase().split(/[/&,()]+/).map(t => t.trim()).filter(t => t.length >= 2 && !stopWords.has(t));
    const isMatched =
      candidateSkillsLower.some(cs => cs.includes(name.toLowerCase()) || name.toLowerCase().includes(cs)) ||
      tokens.some(tok => candidateSkillsLower.some(cs => cs.includes(tok) || tok.includes(cs)) || resumeText.includes(tok));

    if (isMatched) {
      matched_weight += weight;
      matched_skills.push({ skill_name: name, weight });
    } else {
      missing_skills.push({ skill_name: name, weight });
    }
  }

  const weighted_skill_score = total_weight > 0 ? Number(((matched_weight / total_weight) * 100).toFixed(1)) : 100;

  // Simple cosine similarity over term frequencies as fallback
  const tokenize = (txt) => (txt.toLowerCase().match(/[a-z0-9+#.]+/g) || []).filter(w => w.length > 2);
  const jobWords = tokenize(`${job.title || ''} ${job.description || ''} ${jobSkills.map(s => s.skill_name).join(' ')}`);
  const resWords = tokenize(resumeText);
  const vocab = new Set([...jobWords, ...resWords]);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const freqA = {};
  const freqB = {};
  jobWords.forEach(w => { freqA[w] = (freqA[w] || 0) + 1; });
  resWords.forEach(w => { freqB[w] = (freqB[w] || 0) + 1; });
  vocab.forEach(w => {
    const a = freqA[w] || 0;
    const b = freqB[w] || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  });
  const tfidf_similarity = normA && normB ? Number(((dot / (Math.sqrt(normA) * Math.sqrt(normB))) * 100).toFixed(1)) : 0;

  const targetYears = { 'entry level': 1, 'mid level': 3, 'senior level': 5, 'lead / manager': 7, executive: 10 }[
    String(job.experience_level || 'mid level').toLowerCase()
  ] || 3;
  const experience_score = Number((Math.min(1, Math.max(0, Number(candidate.experience_years || 0)) / targetYears) * 100).toFixed(1));

  const edu = String(candidate.education || '').toLowerCase();
  let education_score = 65;
  if (edu.includes('phd') || edu.includes('doctorate')) education_score = 100;
  else if (edu.includes('master') || edu.includes('msc') || edu.includes('mba')) education_score = 90;
  else if (edu.includes('bachelor') || edu.includes('bsc') || edu.includes('btech')) education_score = 80;
  else if (edu.includes('diploma')) education_score = 60;

  const score = Number(
    Math.min(100, Math.max(0, 0.5 * weighted_skill_score + 0.2 * tfidf_similarity + 0.2 * experience_score + 0.1 * education_score)).toFixed(1)
  );

  return {
    score,
    tfidf_similarity,
    weighted_skill_score,
    experience_score,
    education_score,
    matched_skills,
    missing_skills,
    matched_weight,
    total_weight,
    formula: '0.50*WeightedSkills + 0.20*TFIDF_Cosine + 0.20*Experience + 0.10*Education',
    engine: 'nodejs-tfidf-fallback'
  };
}

async function computeMatch(job, candidate) {
  const payload = { job, candidate };
  try {
    return await callFastApiService(payload);
  } catch (_) {
    try {
      return await runPythonScorer(payload);
    } catch (pyErr) {
      console.warn('Falling back to JS scorer:', pyErr.message);
      return computeJsFallback(payload);
    }
  }
}

module.exports = {
  computeMatch,
  runPythonScorer,
  computeJsFallback
};
