// 공연들을 브라우저 저장소에 넣고 꺼낸다
import { isShape } from "./piece.js";
import { stageProblem } from "./show.js";

export const KEY = "blocking-note-shows"; // 첫 앱의 기록은 "blocking-note"에 그대로 있다

const write = (storage, shows) => storage.setItem(KEY, JSON.stringify({ version: 2, shows }));

// problem: null(정상), "broken"(못 읽는 공연이 있어서 뺐음), "unavailable"(저장소를 쓸 수 없음)
export function loadShows(storage, now) {
  let good = [];
  try {
    const text = storage.getItem(KEY);
    if (text === null) return { shows: [], problem: null };
    const { shows, broken } = parse(text);
    good = shows;
    if (broken === null) return { shows, problem: null };
    storage.setItem(`${KEY}-broken-${now}`, broken); // 못 읽는 것을 다른 이름으로 남긴 다음에만 목록에서 뺀다
    write(storage, shows);
    return { shows, problem: "broken" };
  } catch {
    return { shows: good, problem: "unavailable" };
  }
}

// 다른 탭이 그사이 저장했을 수 있다. 그래서 저장소를 다시 읽고 이 공연만 바꾼다.
export function saveShow(storage, show, now) {
  const saved = { ...show, updatedAt: now };
  if (!isReadable(saved)) return false; // 다시 읽지 못할 모양은 저장하지 않는다
  return updateList(storage, now, (shows) =>
    shows.some((s) => s.id === show.id) ? shows.map((s) => (s.id === show.id ? saved : s)) : [...shows, saved],
  );
}

export function removeShow(storage, id) {
  return updateList(storage, Date.now(), (shows) => shows.filter((s) => s.id !== id));
}

function updateList(storage, now, change) {
  const { shows, problem } = loadShows(storage, now);
  if (problem === "unavailable") return false;
  try {
    write(storage, change(shows));
    return true;
  } catch {
    return false; // 저장소가 가득 찼다
  }
}

// 읽을 수 있는 공연만 shows에 담는다. broken은 따로 남길 글. 모두 읽었으면 null
function parse(text) {
  let list;
  try {
    const { version, shows } = JSON.parse(text);
    if (version !== 2 || !Array.isArray(shows)) return { shows: [], broken: text };
    list = shows;
  } catch {
    return { shows: [], broken: text };
  }
  const bad = list.filter((show) => !isReadable(show));
  return { shows: list.filter(isReadable), broken: bad.length > 0 ? JSON.stringify({ version: 2, shows: bad }) : null };
}

// 칸이 아예 없으면 isShow가 오류를 낸다. 그것도 못 읽는 공연이다
export function isReadable(show) {
  try {
    return isShow(show);
  } catch {
    return false;
  }
}

const isText = (value) => typeof value === "string";
const isNumber = Number.isFinite; // 글자 "1"은 숫자가 아니다
const isPoint = (p) => isNumber(p.x) && isNumber(p.y);

function isShow({ id, title, updatedAt, stage, staff, people, groups, acts }) {
  const isPerson = (personId) => people.some((p) => p.id === personId);
  const isGroup = (groupId) => groups.some((g) => g.id === groupId);

  // 막대의 주인: 그 장의 대도구이거나, 그룹이거나, 사람이거나, 음향·조명(null)
  const hasOwner = (act, item) =>
    item.pieceId !== undefined
      ? item.type === "move" && act.setPieces.some((p) => p.id === item.pieceId)
      : item.groupId !== undefined
      ? isGroup(item.groupId) && item.memberIds.length > 0 && item.memberIds.every(isPerson)
      : isPerson(item.personId) || (item.personId === null && item.type === "line");
  const hasContent = (item) =>
    item.type === "move"
      ? isText(item.memo) && item.path.length >= 2 && item.path.every(isPoint)
      : item.type === "line" && isText(item.text);
  const isSong = ({ name, from = 0, full = 1, file = "", marks = [] }) => isText(name) && isNumber(from) && from >= 0 && isNumber(full) && full > 0 && isText(file) && marks.every((mark) => isNumber(mark.at) && isText(mark.name));
  const isItem = (act) => (item) =>
    isText(item.id) && isNumber(item.t) && item.t >= 0 && isNumber(item.d) && item.d > 0 &&
    (item.type === "song" ? isSong(item) : hasOwner(act, item) && hasContent(item));

  // 장마다 노래가 하나이던 때의 모양. 열 때 songs.js의 fillSongs가 새 모양으로 옮긴다
  const isMusic = (music) => isText(music.id) && isText(music.name) && isNumber(music.length) && music.length > 0;

  const isAct = (act) =>
    isText(act.id) &&
    (act.music === undefined || isMusic(act.music)) &&
    people.every((p) => isPoint(act.starts[p.id])) &&
    act.setPieces.every((s) => isText(s.id) && isText(s.name) && isPoint(s) && isShape(s)) &&
    act.items.every(isItem(act));

  return (
    [id, title].every(isText) &&
    isNumber(updatedAt) &&
    stageProblem(stage) === null &&
    staff.every((s) => isText(s.role) && isText(s.name)) &&
    people.every((p) => [p.id, p.name, p.color].every(isText)) &&
    groups.every((g) => [g.id, g.name, g.color].every(isText) && g.memberIds.every(isPerson)) &&
    acts.length > 0 &&
    acts.every(isAct)
  );
}
