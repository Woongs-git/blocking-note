// 공연들을 브라우저 저장소에 넣고 꺼낸다
import { isShape } from "../stage/piece.js";
import { stageProblem } from "./show.js";

// 로그인이 없던 때의 목록. 계정마다 쓰는 목록의 이름은 account.js가 정한다. 첫 앱의 기록은 "blocking-note"에 그대로 있다
export const KEY = "blocking-note-shows";

const write = (storage, key, shows) => storage.setItem(key, JSON.stringify({ version: 2, shows }));

// problem: null(정상), "broken"(못 읽는 공연이 있어서 뺐음), "unavailable"(저장소를 쓸 수 없음)
export function loadShows(storage, now, key = KEY) {
  let good = [];
  try {
    const { shows, broken } = parse(storage.getItem(key));
    good = shows;
    if (broken === null) return { shows, problem: null };
    storage.setItem(`${key}-broken-${now}`, broken); // 못 읽는 것을 다른 이름으로 남긴 다음에만 목록에서 뺀다
    write(storage, key, shows);
    return { shows, problem: "broken" };
  } catch {
    return { shows: good, problem: "unavailable" };
  }
}

// 다른 탭이 저장했을 때 읽기만 한다. 저장소를 고치지 않는다. unread: 이 앱이 못 읽는 공연의 id
// ok가 거짓이면 목록 전체를 읽지 못한 것이라서, 이 탭의 목록과 합치면 안 된다. newer: 더 새로운 앱이 저장한 목록인지
export function peekShows(storage, key = KEY) {
  try {
    const { shows, unread, broken, newer } = parse(storage.getItem(key));
    return { shows, unread: unread.map((s) => s?.id), ok: broken === null || unread.length > 0, newer };
  } catch {
    return { shows: [], unread: [], ok: false };
  }
}

// 다른 탭이 그사이 저장했을 수 있다. 그래서 저장소를 다시 읽고 이 공연만 바꾼다.
export function saveShow(storage, show, now, key = KEY) {
  const saved = { ...show, updatedAt: now };
  if (!isReadable(saved)) return false; // 다시 읽지 못할 모양은 저장하지 않는다
  return updateList(storage, key, now, show.id, (shows) =>
    shows.some((s) => s.id === show.id) ? shows.map((s) => (s.id === show.id ? saved : s)) : [...shows, saved],
  );
}

export function removeShow(storage, id, key = KEY) {
  return updateList(storage, key, Date.now(), id, (shows) => shows.filter((s) => s.id !== id));
}

// 저장하지 못한 공연들(ids)을 다시 저장한다. 또 못 한 것의 id를 돌려준다
// 다른 탭이 그사이 더 새로 저장한 공연은 묻지 않고 덮지 않는다. shows에 없는 것(지우다 만 공연)도 그대로 둔다
export function saveAgain(storage, shows, ids, key = KEY) {
  const stored = peekShows(storage, key).shows;
  return ids.filter((id) => {
    const show = shows.find((s) => s.id === id);
    const newer = stored.some((s) => s.id === id && s.updatedAt > show?.updatedAt);
    return !show || newer || !saveShow(storage, show, show.updatedAt, key);
  });
}

// 못 읽는 공연(unread)은 더 새로운 앱이 저장한 것일 수 있어서, 그대로 다시 적고 덮지도 않는다
function updateList(storage, key, now, id, change) {
  try {
    const { shows, unread, broken, newer } = parse(storage.getItem(key));
    if (newer || unread.some((s) => s?.id === id)) return false;
    if (broken !== null && unread.length === 0) storage.setItem(`${key}-broken-${now}`, broken); // 통째로 망가졌으면 따로 남긴다
    write(storage, key, [...change(shows), ...unread]);
    return true;
  } catch {
    return false; // 저장소를 쓸 수 없거나 가득 찼다
  }
}

// 읽을 수 있는 공연만 shows에, 나머지는 unread에 담는다. broken은 따로 남길 글. 모두 읽었으면 null
// newer: 이 앱보다 새로운 앱이 저장했는지
function parse(text) {
  if (text === null) return { shows: [], unread: [], broken: null };
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    file = null;
  }
  if (file?.version !== 2 || !Array.isArray(file.shows)) return { shows: [], unread: [], broken: text, newer: file?.version > 2 };
  const unread = file.shows.filter((show) => !isReadable(show));
  return { shows: file.shows.filter(isReadable), unread, broken: unread.length > 0 ? JSON.stringify({ version: 2, shows: unread }) : null };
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
