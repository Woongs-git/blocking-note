// 장면 데이터. 고치는 함수는 원본을 바꾸지 않고 새 장면을 돌려준다.
import { displayPath } from "./path.js";
import { STAGE_X, clampPoint } from "./stage.js";

export function createShow() {
  return {
    version: 1,
    people: [{ id: "me", name: "나", color: "#d2401c", start: { x: -11, y: 4 } }],
    setPieces: [],
    cues: [],
  };
}

export function setStarts(show, positions) {
  return {
    ...show,
    people: show.people.map((p) => (positions[p.id] ? { ...p, start: positions[p.id] } : p)),
  };
}

const indexOf = (show, cueId) => show.cues.findIndex((c) => c.id === cueId);

// 고른 줄 바로 뒤에 새 줄을 넣는다. cueId가 null이면 맨 앞이다.
function insertAfter(show, cueId, cue) {
  return { show: { ...show, cues: show.cues.toSpliced(indexOf(show, cueId) + 1, 0, cue) }, cueId: cue.id };
}

// 그린 길을 넣는다. 고른 줄에서 이미 움직인 사람이 있으면 새 줄을 만들어 이어 간다.
export function addMoves(show, cueId, paths, newCueId) {
  const moves = Object.fromEntries(Object.entries(paths).map(([id, path]) => [id, { path }]));
  const cue = show.cues[indexOf(show, cueId)];
  const alreadyMoved = cue && Object.keys(moves).some((id) => cue.moves[id]);
  if (!cue || alreadyMoved) return insertAfter(show, cueId, { id: newCueId, line: "", speakerId: null, memo: "", moves });
  const filled = { ...cue, moves: { ...cue.moves, ...moves } };
  return { show: { ...show, cues: show.cues.map((c) => (c === cue ? filled : c)) }, cueId };
}

// index번째 줄부터 거꾸로 훑어, 마지막으로 움직인 길의 끝점을 찾는다
function positionAtIndex(show, personId, index) {
  for (let i = index; i >= 0; i--) {
    const move = show.cues[i].moves[personId];
    if (move) return move.path.at(-1);
  }
  return show.people.find((p) => p.id === personId).start;
}

export const positionAt = (show, personId, cueId) => positionAtIndex(show, personId, indexOf(show, cueId));

// 그 줄에서 화면에 그릴 길. 안 움직였으면 null
export function shownPath(show, personId, cueId) {
  const index = indexOf(show, cueId);
  const move = show.cues[index]?.moves[personId];
  return move ? displayPath(move.path, positionAtIndex(show, personId, index - 1)) : null;
}

// 한 사람의 길만 지운다. 줄은 남아서, 새로 그리면 같은 줄에 들어간다.
export function removeMove(show, cueId, personId) {
  const cues = show.cues.map((cue) => {
    if (cue.id !== cueId) return cue;
    const { [personId]: _erased, ...rest } = cue.moves;
    return { ...cue, moves: rest };
  });
  return { ...show, cues };
}

// 대사를 넣는다. 고른 줄에 대사가 없으면 그 줄에 붙이고, 있으면 바로 뒤에 새 줄을 만든다.
// newRow면 대사가 없는 줄을 보고 있어도 새 줄을 만든다. speakerId가 null이면 카운트나 음악이다.
export function addLine(show, cueId, text, newCueId, { speakerId = null, newRow = false } = {}) {
  const line = text.trim();
  if (!line) return { show, cueId };
  const cue = show.cues[indexOf(show, cueId)];
  if (!cue || cue.line || newRow) {
    return insertAfter(show, cueId, { id: newCueId, line, speakerId, memo: "", moves: {} });
  }
  return { show: { ...show, cues: show.cues.map((c) => (c === cue ? { ...cue, line, speakerId } : c)) }, cueId };
}

const COLORS = ["#d2401c", "#3d6fb4", "#3f8560", "#8a5a9e", "#8f6a1f", "#2f7f8c", "#b04a78", "#5f6b2e"];

// 새 사람은 상수 윙에서 비어 있는 자리에 서고, 아직 안 쓴 색을 받는다
export function addPerson(show, name, id) {
  const trimmed = name.trim();
  if (!trimmed) return show;
  const { people } = show;
  const y = [8, 6, 4, 2, 7, 5, 3, 1].find((y) => !people.some((p) => p.start.x === 11 && p.start.y === y)) ?? 8;
  const color = COLORS.find((c) => !people.some((p) => p.color === c)) ?? COLORS[people.length % COLORS.length];
  return { ...show, people: [...people, { id, name: trimmed, color, start: { x: 11, y } }] };
}

export function renamePerson(show, id, name) {
  const trimmed = name.trim();
  if (!trimmed) return show;
  return { ...show, people: show.people.map((p) => (p.id === id ? { ...p, name: trimmed } : p)) };
}

// 사람을 지우면 모든 줄에서 그 사람의 길을 뺀다. 대사는 남기고 말하는 사람만 비운다.
export function removePerson(show, id) {
  if (show.people.length === 1) return show;
  const cues = show.cues.map((cue) => {
    const { [id]: _gone, ...rest } = cue.moves;
    return { ...cue, moves: rest, speakerId: cue.speakerId === id ? null : cue.speakerId };
  });
  return { ...show, people: show.people.filter((p) => p.id !== id), cues };
}

// 고른 사람이나 줄이 없어졌으면 남아 있는 것으로 바꾼다. 사람은 첫 사람, 줄은 마지막 줄이다.
export function validSelection(show, { focusId, picked, cueId }) {
  const exists = (id) => show.people.some((p) => p.id === id);
  const focus = exists(focusId) ? focusId : show.people[0].id;
  const still = picked.filter(exists);
  const cueExists = cueId === null || indexOf(show, cueId) >= 0;
  return {
    focusId: focus,
    picked: still.length ? still : [focus],
    cueId: cueExists ? cueId : (show.cues.at(-1)?.id ?? null),
  };
}

export function editCue(show, id, changes) {
  const cues = show.cues.map((cue) => {
    if (cue.id !== id) return cue;
    const next = { ...cue, ...changes };
    const line = next.line.trim();
    return { ...next, line, memo: next.memo.trim(), speakerId: line ? next.speakerId : null };
  });
  return { ...show, cues };
}

// 줄을 위(-1)나 아래(+1)로 한 칸 옮긴다
export function moveCue(show, id, step) {
  const from = indexOf(show, id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= show.cues.length) return show;
  const cues = [...show.cues];
  [cues[from], cues[to]] = [cues[to], cues[from]];
  return { ...show, cues };
}

// 줄을 지우고 바로 앞줄을 고른다. 앞줄이 없으면 다음 줄이다.
export function removeCue(show, id) {
  const index = indexOf(show, id);
  const cues = show.cues.filter((c) => c.id !== id);
  return { show: { ...show, cues }, cueId: (cues[index - 1] ?? cues[0])?.id ?? null };
}

// 대도구는 장면 내내 같은 자리에 있어서 줄(cues)이 아니라 장면에 바로 넣는다
export function addSetPiece(show, name, id) {
  const trimmed = name.trim();
  if (!trimmed) return show;
  const taken = (x) => show.setPieces.some((p) => p.x === x && p.y === 5);
  const x = [0, 3, -3, 6, -6, 9, -9].find((x) => !taken(x)) ?? 0;
  return { ...show, setPieces: [...show.setPieces, { id, name: trimmed, x, y: 5 }] };
}

export function updateSetPiece(show, id, changes) {
  const setPieces = show.setPieces.map((piece) => {
    if (piece.id !== id) return piece;
    const next = { ...piece, ...changes };
    return { ...next, name: next.name.trim() || piece.name, ...clampPoint(next, STAGE_X) };
  });
  return { ...show, setPieces };
}

export const removeSetPiece = (show, id) => ({ ...show, setPieces: show.setPieces.filter((p) => p.id !== id) });
