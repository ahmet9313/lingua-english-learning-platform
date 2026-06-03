import { http } from './http';

export const authApi = {
  register: (body) => http.post('/auth/register', body),
  login: (body) => http.post('/auth/login', body),
  me: () => http.get('/auth/me'),
};

export const profileApi = {
  get: () => http.get('/profile'),
  update: (body) => http.patch('/profile', body),
  uploadAvatar: (file) => {
    const fd = new FormData();
    fd.append('avatar', file);
    return http.post('/profile/avatar', fd);
  },
  getKeys: () => http.get('/profile/keys'),
  setKey: (provider, body) => http.put(`/profile/keys/${provider}`, body),
  deleteKey: (provider) => http.del(`/profile/keys/${provider}`),
};

export const statsApi = {
  dashboard: () => http.get('/stats/dashboard'),
  quote: () => http.get('/stats/quote/today'),
  logActivity: (body) => http.post('/stats/activity', body),
};

export const storiesApi = {
  list: () => http.get('/stories'),
  get: (id) => http.get(`/stories/${id}`),
  generate: (body) => http.post('/stories/generate', body),
  remove: (id) => http.del(`/stories/${id}`),
};

export const assistantApi = {
  personalities: () => http.get('/assistant/personalities'),
  session: (body) => http.post('/assistant/session', body),
  evaluate: (body) => http.post('/assistant/evaluate', body),
};

export const mangaApi = {
  list: (q) => http.get(`/manga/series${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  create: (body) => http.post('/manga/series', body),
  get: (id) => http.get(`/manga/series/${id}`),
  update: (id, body) => http.patch(`/manga/series/${id}`, body),
  remove: (id) => http.del(`/manga/series/${id}`),
  uploadPages: (id, files) => {
    const fd = new FormData();
    [...files].forEach((f) => fd.append('images', f));
    return http.post(`/manga/series/${id}/pages`, fd);
  },
  blocks: (pageId) => http.get(`/manga/pages/${pageId}`),
  ocr: (pageId) => http.post(`/manga/pages/${pageId}/ocr`),
  addBlock: (pageId, body) => http.post(`/manga/pages/${pageId}/blocks`, body),
  updateBlock: (id, body) => http.patch(`/manga/blocks/${id}`, body),
  translateBlock: (id) => http.post(`/manga/blocks/${id}/translate`),
  removeBlock: (id) => http.del(`/manga/blocks/${id}`),
  autosave: (id, body) => http.post(`/manga/series/${id}/autosave`, body),
  exportTxt: (id) => http.get(`/manga/series/${id}/export`),
};

export const novelsApi = {
  list: () => http.get('/novels'),
  get: (id) => http.get(`/novels/${id}`),
  create: (formData) => http.post('/novels', formData),
  update: (id, body) => http.patch(`/novels/${id}`, body),
  remove: (id) => http.del(`/novels/${id}`),
  repaginate: (id, body) => http.post(`/novels/${id}/repaginate`, body),
  aiFulltext: (id) => http.post(`/novels/${id}/ai-fulltext`),
  partBlocks: (partId) => http.get(`/novels/parts/${partId}/blocks`),
  updateBlock: (id, body) => http.patch(`/novels/blocks/${id}`, body),
};

export const vocabApi = {
  words: (level) => http.get(`/vocab/words?level=${level}`),
  statusMap: (lemmas) => http.post('/vocab/words/status-map', { lemmas }),
  setStatus: (lemma, status) => http.put('/vocab/words/status', { lemma, status }),
  saved: () => http.get('/vocab/saved'),
  save: (body) => http.post('/vocab/saved', body),
  updateSaved: (id, body) => http.patch(`/vocab/saved/${id}`, body),
  aiEdit: (id, instruction) => http.post(`/vocab/saved/${id}/ai-edit`, { instruction }),
  removeSaved: (id) => http.del(`/vocab/saved/${id}`),
};

export const practiceApi = {
  deck: (type, limit = 20) => http.get(`/practice/deck?type=${type}&limit=${limit}`),
  result: (body) => http.post('/practice/result', body),
};

export const translateApi = {
  quick: (text) => http.post('/translate/quick', { text }),
  dictionary: (word) => http.post('/translate/dictionary', { word }),
  ai: (text, sentence) => http.post('/translate/ai', { text, sentence }),
};

export const ttsApi = {
  voices: () => http.get('/tts/voices'),
};
