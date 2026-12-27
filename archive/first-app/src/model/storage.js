// 장면을 브라우저 저장소에 넣고 꺼낸다
import { createShow } from "./show.js";

const KEY = "blocking-note";

export function saveShow(storage, show, focusId) {
  try {
    storage.setItem(KEY, JSON.stringify({ ...show, focusId }));
    return true;
  } catch {
    return false; // 저장소가 가득 찼거나 막혀 있다
  }
}

// problem: null(정상), "broken"(망가져서 새로 시작), "unavailable"(저장소를 쓸 수 없음)
export function loadShow(storage, now = Date.now()) {
  const fresh = (problem) => ({ show: createShow(), focusId: createShow().people[0].id, problem });
  try {
    const text = storage.getItem(KEY);
    if (text === null) return fresh(null);
    const saved = parse(text);
    if (saved) return { ...saved, problem: null };
    storage.setItem(`${KEY}-broken-${now}`, text); // 원본을 다른 이름으로 남긴다
    return fresh("broken");
  } catch {
    return fresh("unavailable");
  }
}

// 읽을 수 없거나 모양이 틀리면 null
function parse(text) {
  try {
    const { focusId, ...show } = JSON.parse(text);
    if (!isShow(show)) return null;
    const known = show.people.some((p) => p.id === focusId);
    return { show, focusId: known ? focusId : show.people[0].id };
  } catch {
    return null;
  }
}

const isText = (value) => typeof value === "string";
const isPoint = (p) => Number.isFinite(p.x) && Number.isFinite(p.y); // 글자 "1"은 숫자가 아니다

function isShow({ version, people, setPieces, cues }) {
  if (version !== 1 || ![people, setPieces, cues].every(Array.isArray) || people.length === 0) return false;
  const isPerson = (id) => people.some((p) => p.id === id);
  const isMove = ([id, move]) => isPerson(id) && move.path.length >= 2 && move.path.every(isPoint);
  return (
    people.every((p) => [p.id, p.name, p.color].every(isText) && isPoint(p.start)) &&
    setPieces.every((s) => [s.id, s.name].every(isText) && isPoint(s)) &&
    cues.every(
      (c) =>
        [c.id, c.line, c.memo].every(isText) &&
        (c.speakerId === null || isPerson(c.speakerId)) &&
        Object.entries(c.moves).every(isMove),
    )
  );
}
