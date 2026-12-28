// 서버에 말 거는 곳은 여기 하나다
export class Offline extends Error {} // 서버에 닿지 못했다
export class ServerError extends Error {} // 닿았지만 서버가 망가졌다

const LONGEST = 15_000; // 밀리초. 답이 없는 서버를 끝없이 기다리지 않는다
const LONGEST_FILE = 15 * 60_000; // 음악은 느린 인터넷에서 몇 분이 걸린다

// body: JSON으로 보낼 것, 또는 그대로 보낼 파일(Blob)
// userId: 화면이 아는 계정. 다른 탭에서 계정을 바꿨으면 서버가 401로 거절한다
export async function request(method, path, body, userId) {
  let response, text;
  const isFile = body instanceof Blob;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { ...(body && !isFile && { "Content-Type": "application/json" }), ...(userId && { "X-User-Id": String(userId) }) },
      body: isFile ? body : body && JSON.stringify(body),
      signal: AbortSignal.timeout(isFile ? LONGEST_FILE : LONGEST),
    });
    text = await response.text();
  } catch {
    throw new Offline();
  }
  if (response.status >= 500) throw new ServerError();
  try {
    return { status: response.status, data: JSON.parse(text) };
  } catch {
    if (response.status === 413) return { status: 413, data: null }; // 너무 크면 서버가 읽다가 끊어서 JSON이 아니다
    throw new ServerError();
  }
}

// 음악 파일을 받는다. 서버에도 없으면 null. 받지 못한 것(오류)과 다르다
async function getMusic(userId, id) {
  try {
    const response = await fetch(`/api/music/${id}`, { headers: { "X-User-Id": String(userId) }, signal: AbortSignal.timeout(LONGEST_FILE) });
    if (response.status === 404 || response.status === 422) return null; // 422: 서버가 받지 않는 모양의 이름표라서 있을 수 없다
    // 와이파이 안내 화면 같은 것을 음악으로 저장하지 않게 종류도 본다
    if (response.ok && response.headers.get("Content-Type") === "application/octet-stream") return await response.blob();
  } catch {
    throw new Offline();
  }
  throw new ServerError();
}

export const api = {
  config: () => request("GET", "/config"),
  me: () => request("GET", "/me"),
  login: (credential) => request("POST", "/login", { credential }),
  testLogin: (name) => request("POST", "/test-login", { name }),
  logout: () => request("POST", "/logout"),
  listShows: (userId) => request("GET", "/shows", undefined, userId),
  getShow: (userId, id) => request("GET", `/shows/${id}`, undefined, userId),
  putShow: (userId, id, show, base) => request("PUT", `/shows/${id}`, { show, base }, userId),
  deleteShow: (userId, id, base) => request("DELETE", `/shows/${id}?base=${base}`, undefined, userId),
  listMusic: (userId) => request("GET", "/music", undefined, userId),
  getMusic,
  putMusic: (userId, id, file) => request("PUT", `/music/${id}`, file, userId),
};
