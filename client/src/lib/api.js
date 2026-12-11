// fetch wrapper: bearer token, JSON in/out, typed errors, upload progress, SSE-over-fetch.
const TOKEN_KEY = 'lingua_token';
let token = localStorage.getItem(TOKEN_KEY);
let onUnauthorized = () => {};

export const getToken = () => token;
export function setToken(next) {
  token = next || null;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

const authHeader = () => (token ? { Authorization: `Bearer ${token}` } : {});

// Answers that did not come from our API (a reverse proxy's own error page).
const PROXY_ERRORS = {
  413: 'Dosya çok büyük.',
  502: 'Sunucu şu an yanıt vermiyor. Biraz sonra tekrar dene.',
  503: 'Sunucu şu an yanıt vermiyor. Biraz sonra tekrar dene.',
  504: 'İşlem çok uzun sürdü ve zaman aşımına uğradı. Tekrar dene.',
};

function toError(status, data) {
  if (status === 401 && token) onUnauthorized();
  return new ApiError((data && data.error) || PROXY_ERRORS[status] || `İstek başarısız (${status})`, status, data);
}

async function request(method, url, body, { signal } = {}) {
  const headers = authHeader();
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`/api${url}`, { method, headers, body: payload, signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Sunucuya ulaşılamıyor. Bağlantını kontrol et.', 0);
  }
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json() : null;
  if (!res.ok) throw toError(res.status, data);
  return data;
}

export const api = {
  get: (url, opts) => request('GET', url, undefined, opts),
  post: (url, body, opts) => request('POST', url, body, opts),
  put: (url, body, opts) => request('PUT', url, body, opts),
  patch: (url, body, opts) => request('PATCH', url, body, opts),
  del: (url, opts) => request('DELETE', url, undefined, opts),

  /** Binary response (TTS audio). */
  async blob(url, body) {
    const res = await fetch(`/api${url}`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw toError(res.status, await res.json().catch(() => null));
    return res.blob();
  },

  /** Multipart upload with progress (fetch cannot report upload progress). */
  upload(url, formData, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api${url}`);
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.responseType = 'json';
      if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
      xhr.onload = () =>
        xhr.status >= 200 && xhr.status < 300 ? resolve(xhr.response) : reject(toError(xhr.status, xhr.response));
      xhr.onerror = () => reject(new ApiError('Yükleme başarısız. Bağlantını kontrol et.', 0));
      xhr.send(formData);
    });
  },

  /** POST that answers with a server-sent event stream; onEvent gets each parsed `data:` payload. */
  async stream(url, body, onEvent, { signal } = {}) {
    const res = await fetch(`/api${url}`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
      signal,
    });
    if (!res.ok || !res.body) throw toError(res.status, await res.json().catch(() => null));
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const chunks = buffer.split('\n\n');
      buffer = chunks.pop();
      for (const chunk of chunks) {
        if (!chunk.startsWith('data: ')) continue;
        try {
          onEvent(JSON.parse(chunk.slice(6)));
        } catch {
          /* ignore malformed event */
        }
      }
    }
  },
};
