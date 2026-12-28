import { afterEach, expect, test, vi } from "vitest";
import { Offline, ServerError, api, request } from "../api.js";

const answer = (status, text) => vi.stubGlobal("fetch", vi.fn(async () => new Response(text, { status })));
afterEach(() => vi.unstubAllGlobals());

test("보낼 내용을 JSON으로 보내고 답을 돌려준다", async () => {
  answer(200, '{"id":1,"name":"가"}');
  expect(await request("POST", "/test-login", { name: "가" })).toEqual({ status: 200, data: { id: 1, name: "가" } });
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("/api/test-login");
  expect(options).toMatchObject({ method: "POST", body: '{"name":"가"}', headers: { "Content-Type": "application/json" } });
});

test("거절(401)은 오류가 아니라 답이다", async () => {
  answer(401, '{"detail":"Unauthorized"}');
  expect((await request("GET", "/me")).status).toBe(401);
});

test("서버에 닿지 못하면 Offline", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
  await expect(request("GET", "/me")).rejects.toBeInstanceOf(Offline);
});

test("서버가 망가졌거나(5xx) 우리 서버의 답이 아니면 ServerError", async () => {
  answer(502, "");
  await expect(request("GET", "/me")).rejects.toBeInstanceOf(ServerError);
  answer(200, "<!DOCTYPE html>"); // 카페 와이파이의 안내 화면 같은 것
  await expect(request("GET", "/me")).rejects.toBeInstanceOf(ServerError);
});

test("공연을 보낼 때는 화면이 아는 계정 번호를 함께 보낸다", async () => {
  answer(200, '{"revision":1}');
  await api.putShow(7, "s", { id: "s" }, 0);
  await api.deleteShow(7, "s", 3);
  const [[putUrl, put], [deleteUrl, remove]] = fetch.mock.calls;
  expect(putUrl).toBe("/api/shows/s");
  expect(put).toMatchObject({ method: "PUT", body: '{"show":{"id":"s"},"base":0}', headers: { "Content-Type": "application/json", "X-User-Id": "7" } });
  expect(deleteUrl).toBe("/api/shows/s?base=3");
  expect(remove).toMatchObject({ method: "DELETE", headers: { "X-User-Id": "7" } });
});

test("너무 커서 거절한 답(413)은 JSON이 아니어도 답이다", async () => {
  answer(413, "Request body too large");
  expect(await request("PUT", "/shows/s", {})).toEqual({ status: 413, data: null });
});

test("음악 파일은 JSON으로 바꾸지 않고 그대로 보낸다", async () => {
  answer(200, "null");
  const file = new Blob(["la"], { type: "audio/mpeg" });
  await api.putMusic(7, "m", file);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("/api/music/m");
  expect(options.body).toBe(file);
  expect(options.headers).toEqual({ "X-User-Id": "7" });
});

test("음악을 받는다. 서버에도 없으면(404) null", async () => {
  const music = (status, type) => vi.stubGlobal("fetch", vi.fn(async () => new Response("la", { status, headers: { "Content-Type": type } })));
  music(200, "application/octet-stream");
  expect(await (await api.getMusic(7, "m")).text()).toBe("la");
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("/api/music/m");
  expect(options.headers).toEqual({ "X-User-Id": "7" });
  music(404, "application/json");
  expect(await api.getMusic(7, "m")).toBe(null);
  music(422, "application/json"); // 서버가 받지 않는 모양의 이름표. 서버에 있을 수 없다
  expect(await api.getMusic(7, "m")).toBe(null);
});

test("음악을 받지 못한 것은 없는 것과 다르다", async () => {
  answer(401, "{}"); // 로그인이 풀렸다
  await expect(api.getMusic(7, "m")).rejects.toBeInstanceOf(ServerError);
  answer(502, "");
  await expect(api.getMusic(7, "m")).rejects.toBeInstanceOf(ServerError);
  answer(200, "<!DOCTYPE html>"); // 와이파이 안내 화면을 음악으로 저장하지 않는다
  await expect(api.getMusic(7, "m")).rejects.toBeInstanceOf(ServerError);
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
  await expect(api.getMusic(7, "m")).rejects.toBeInstanceOf(Offline);
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, headers: new Headers({ "Content-Type": "application/octet-stream" }), blob: async () => { throw new TypeError("network error"); } }))); // 받다가 끊겼다
  await expect(api.getMusic(7, "m")).rejects.toBeInstanceOf(Offline);
});
