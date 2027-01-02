// 말에 나온 배역, 그룹, 대도구의 이름과 번호 자리("하수 4,2")를 기호 하나로 가린다. 처음 보는 이름과 숫자도 규칙과 모델이 읽을 수 있다
import { SURNAMES } from "../../src/model/script/script.js";

const MARKS = { person: "\uE000", group: "\uE001", piece: "\uE002", spot: "\uE003" };
// 번호 한 칸은 1m. 하수와 상수의 번호는 센터에서, 업과 다운의 번호는 객석 쪽 끝에서 센다. "하수 3걸음"의 3은 자리가 아니다
// "각 4,2"는 저마다 나온 쪽의 4,2라서 하수인지 상수인지 모른다
const NUMBER = "\\d+(?:\\.\\d+)?";
const UP = "(?:\\s*[,/]?\\s*업\\s*|\\s*[,/]\\s*)";
const SPOT = `(?:(?<![가-힣\\d])(?:(?<side>하수|상수)\\s*(?<x>${NUMBER})번?(?:${UP}(?<y>${NUMBER})번?)?|(?<middle>센터\\s*(?:업|다운)?|업|다운)\\s*(?<up>${NUMBER})번?)|(?<=(?<![가-힣])각[각자]?\\s*)(?<eachX>${NUMBER})\\s*[,/]\\s*(?<eachY>${NUMBER})번?)(?!\\.\\d|\\s*(?:[,/]?\\s*\\d|번?째|걸음|발|미터|m|센티|명|개|초|분))`;
const AFTER_ONE = "(?=[이가은는을를와과의에로으도한쪽앞뒤옆]|\\s|$)"; // 한 글자 이름("문")은 "문제" 속에도 있어서, 낱말로 따로 있을 때만 찾는다
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lettersIn = (text) => [...text].length;

// 부르는 이름 → { kind, ids }. 같은 이름이 여럿이면 ids도 여럿이다
function calledNames({ people, groups }, { setPieces }) {
  const called = new Map();
  const add = (name, kind, id) => {
    if (!called.has(name)) called.set(name, { kind, ids: [] });
    if (called.get(name).kind === kind) called.get(name).ids.push(id);
  };
  for (const [kind, all] of [["group", groups], ["person", people], ["piece", setPieces]]) {
    for (const { id, name } of all) if (name.trim()) add(name.trim(), kind, id);
  }
  // "김민수"를 "민수"라고도 부른다. 진짜 이름이 "민수"인 것이 있으면 그것이 먼저다
  const full = new Set(called.keys());
  for (const { id, name } of people) {
    const short = name.trim().slice(1);
    if (lettersIn(short) >= 2 && SURNAMES.includes(name.trim()[0]) && !full.has(short)) add(short, "person", id);
  }
  return called;
}

function spotOf({ side, x, y, middle, up, eachX, eachY }) {
  if (eachX) return { x: +eachX, y: +eachY, anySide: true };
  if (side) return { x: side === "하수" ? -x : +x, y: y ? +y : null };
  return { x: middle.startsWith("센터") ? 0 : null, y: +up };
}

// { text, names: [{ at, name, kind, ids }] }. at은 가린 글에서 몇 번째 글자인지. 번호 자리는 ids 대신 x, y(미터)이고, 말하지 않은 쪽은 null. anySide면 하수인지 상수인지 모른다
export function hideNames(text, show, act) {
  const called = calledNames(show, act);
  const patterns = [...called.keys()].sort((a, b) => b.length - a.length).map((name) => (lettersIn(name) === 1 ? `(?<!\\S)${escape(name)}${AFTER_ONE}` : escape(name)));
  const names = [];
  let hidden = "";
  let from = 0;
  for (const { 0: name, index, groups } of text.matchAll(new RegExp([...patterns, SPOT].join("|"), "g"))) {
    const found = called.get(name) ?? { kind: "spot", ...spotOf(groups) };
    hidden += text.slice(from, index);
    names.push({ at: lettersIn(hidden), name, ...found });
    hidden += MARKS[found.kind];
    from = index + name.length;
  }
  return { text: hidden + text.slice(from), names };
}
