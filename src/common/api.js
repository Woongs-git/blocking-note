// 서버에 말 거는 곳은 여기 하나다
export class Offline extends Error {} // 서버에 닿지 못했다
export class ServerError extends Error {} // 닿았지만 서버가 망가졌다

const LONGEST = 15_000; // 밀리초. 답이 없는 서버를 끝없이 기다리지 않는다

// userId: 화면이 아는 계정. 다른 탭에서 계정을 바꿨으면 서버가 401로 거절한다
export async function request(method, path, body, userId) {
  let response, text;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { ...(body && { "Content-Type": "application/json" }), ...(userId && { "X-User-Id": String(userId) }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(LONGEST),
    });
    text = await response.text();
  } catch {
    throw new Offline();
  }
  if (response.status >= 500) throw new ServerError();
  try {
    return { status: response.status, data: JSON.parse(text) };
  } catch {
    throw new ServerError();
  }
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
};
