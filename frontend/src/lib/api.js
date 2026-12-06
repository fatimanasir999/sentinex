import { API_URL, AI_URL } from './constants';

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

/* Shared fetch wrapper. `base` picks the Express API or the FastAPI AI service; `form` sends multipart. */
async function request(path, { method = 'GET', body, form, token, base = API_URL, down } = {}) {
  let res;
  try {
    res = await fetch(base + path, {
      method,
      headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: form || (body ? JSON.stringify(body) : undefined)
    });
  } catch {
    throw new ApiError(down || `Cannot reach the backend at ${base}. Start it, or set NEXT_PUBLIC_USE_DEMO=true.`, 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(json.error || json.detail || 'Request failed (' + res.status + ')', res.status);
  return json;
}

const aiDown = `Can't reach the AI service at ${AI_URL}. Start it with: uvicorn app.main:app --port 8000 (inside ai_service).`;

export const api = {
  login: (email, password) => request('/api/auth/login', { method: 'POST', body: { email, password } }),
  cardLogin: (cardId) => request('/api/auth/card', { method: 'POST', body: { cardId } }),
  bootstrap: (token) => request('/api/bootstrap', { token }),
  aiHealth: () => request('/health', { base: AI_URL, down: aiDown }),
  analyzeVideo: (token, form) => request('/videos/analyze', { method: 'POST', form, token, base: AI_URL, down: aiDown }),
  aiJob: (token, id) => request('/jobs/' + id, { token, base: AI_URL, down: aiDown }),
  users: (token) => request('/api/users', { token }),
  createUser: (token, body) => request('/api/users', { method: 'POST', body, token }),
  updateUser: (token, id, body) => request('/api/users/' + id, { method: 'PATCH', body, token }),
  deleteUser: (token, id) => request('/api/users/' + id, { method: 'DELETE', token }),
  createCamera: (token, body) => request('/api/cameras', { method: 'POST', body, token }),
  updateCamera: (token, id, body) => request('/api/cameras/' + id, { method: 'PATCH', body, token }),
  deleteCamera: (token, id) => request('/api/cameras/' + id, { method: 'DELETE', token }),
  setIncidentStatus: (token, id, status) => request('/api/incidents/' + id, { method: 'PATCH', body: { status }, token })
};
