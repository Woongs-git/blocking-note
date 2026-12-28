import { canReceive, freeTitle } from "./showFile.js";

// 서버에 무엇을 보내고 받을지 정한다. 공연마다 적어 두는 것:
// revision: 마지막으로 서버와 맞춘 번호 / unsent: 못 보낸 것이 있는지 / removed: 지웠는지
// sent: 보냈지만 답을 못 받은 것들의 updatedAt. 답만 끊겼을 때 "다른 컴퓨터가 고쳤다"고 착각하지 않으려고 적는다
// accepted: 마지막으로 서버가 받은 내용의 updatedAt. 이 컴퓨터에 적힌 것과 견주어 본다(noteOpened, isOutdated)
const NEW = { revision: 0, unsent: true, removed: false, sent: [] };

const edit = (state, id, change) => ({ ...state, [id]: { ...NEW, ...state[id], ...change } });
const sentOf = (state, id) => state[id]?.sent ?? [];

// before: 고치기 전에 이 탭이 보고 있던 내용의 updatedAt. 옛것을 보고 고쳤으면 서버의 것과 엇갈린 것으로 본다
export const noteSaved = (state, id, before) => edit(before === undefined ? state : noteOpened(state, id, before), id, { unsent: true, removed: false });
export const noteRemoved = (state, id) => edit(state, id, { unsent: true, removed: true });
export const noteSending = (state, id, updatedAt) => edit(state, id, { sent: [...new Set([...sentOf(state, id), updatedAt])] });

// updatedAt: 지금 공연의 것(지웠으면 undefined). accepted: 서버가 가진 것. 둘이 다르면 그사이 또 고친 것이다
export const noteAccepted = (state, id, revision, updatedAt, accepted = sentOf(state, id).at(-1)) =>
  edit(state, id, { revision, unsent: updatedAt !== accepted, sent: [], accepted });

// 앱을 열 때 부른다. updatedAt: 이 컴퓨터에 적혀 있는 것
// 브라우저에 자리가 없으면 새 내용이 서버에만 가고 여기에는 옛것이 남는다. 번호를 믿으면 옛것으로 서버의 것을 덮는다
// 번호를 0으로 하면, 고친 것이 없을 때는 서버의 것을 받고 있을 때는 엇갈린 것으로 보아 둘 다 남긴다
// 여기 것이 더 새것이면 고치고도 "못 보냄"을 적지 못한 것이다
export function noteOpened(state, id, updatedAt) {
  const note = state[id];
  if (!note || note.removed) return state;
  const isOld = note.accepted !== undefined && (note.unsent ? note.accepted > updatedAt : note.accepted !== updatedAt);
  if (isOld) return edit(state, id, { revision: 0, sent: [], unsent: note.unsent || updatedAt > note.accepted });
  const known = sentOf(state, id).filter((at) => at <= updatedAt);
  return known.length === sentOf(state, id).length ? state : edit(state, id, { sent: known });
}

// 이 탭이 든 것(updatedAt)이 서버가 받은 것보다 옛것인지. 다른 탭이 고친 표시만 보고 옛것을 보내면 새 내용을 덮는다
// 번호가 0이면 보내도 서버가 409로 막아 준다
export const isOutdated = (state, id, updatedAt) => state[id]?.revision > 0 && state[id].accepted > updatedAt;

// 지우기를 보내는 사이에 되살렸으면 다시 올려야 한다
const noteDeleted = (state, id, revision) => edit(state, id, { revision, unsent: !state[id].removed, sent: [] });

// ids: 지금 있는 공연들. 상태에 없는 공연은 올린 적이 없는 것이다
// 목록에 없다고 해서 지우지 않는다. 목록을 못 읽은 날 서버의 공연까지 지워지기 때문이다
export function toSend(state, ids) {
  const puts = ids
    .filter((id) => !state[id] || (state[id].unsent && !state[id].removed))
    .map((id) => ({ id, kind: "put", base: state[id]?.revision ?? 0 }));
  const deletes = Object.entries(state)
    .filter(([, { revision, unsent, removed, sent = [], accepted }]) => removed && unsent && (revision > 0 || sent.length > 0 || accepted !== undefined))
    .map(([id, { revision }]) => ({ id, kind: "delete", base: revision }));
  return [...puts, ...deletes];
}

// 저장 버튼에 보일 것. unsaved: 브라우저에도 못 적었는지, unsent: 서버에 아직 안 갔는지, stuck: 보내 봤는데 안 됐는지
// behind: 서버에 더 새 내용이 있는데 아직 못 받았는지
export function saveState({ unsaved, unsent, stuck, behind }) {
  if (unsaved) return "failed";
  if (!unsent) return behind ? "behind" : "saved";
  return stuck ? "local" : "sending";
}

// 서버의 답을 상태에 적는다. refused: 받지 않은 까닭. null이면 받았거나 번호를 맞춰 다시 보내면 되는 것
export function noteAnswer(state, { id, kind }, { status, data }, updatedAt) {
  const isDelete = kind === "delete";
  if (status === 200) {
    return { state: isDelete ? noteDeleted(state, id, data.revision) : noteAccepted(state, id, data.revision, updatedAt), refused: null };
  }
  if (status === 409) {
    if (isDelete && !data.show) return { state: noteDeleted(state, id, data.revision), refused: null }; // 이미 없다
    const theirs = data.show?.updatedAt;
    const isOurs = theirs !== undefined && (sentOf(state, id).includes(theirs) || theirs === updatedAt);
    return isOurs ? { state: noteAccepted(state, id, data.revision, updatedAt, theirs), refused: null } : { state, refused: "conflict" };
  }
  return { state, refused: { 413: "big", 403: "many" }[status] ?? "rejected" };
}

// 무엇을 받을지. remote: 서버의 목록 [{ id, revision, deleted }]. get: 받을 것, drop: 서버에서 지워져서 여기서도 뺄 것
// 못 보낸 것이 있는 공연은 건드리지 않는다. 덮으면 고친 것이 사라진다
// ids: 이 컴퓨터에 있는 공연들. 번호는 맞는데 공연이 없으면 이 컴퓨터의 기록이 망가진 것이라서 다시 받는다
export function toReceive(state, remote, ids) {
  const isLost = (id) => !state[id].removed && !ids.includes(id);
  const newer = remote.filter(({ id, revision }) => !state[id] || (!state[id].unsent && (state[id].revision < revision || isLost(id))));
  return {
    get: newer.filter((s) => !s.deleted).map((s) => s.id),
    drop: newer.filter((s) => s.deleted && state[s.id] && !state[s.id].removed).map((s) => s.id),
  };
}

// 양쪽에서 따로 고쳤을 때 어떻게 할지. mine: 이 컴퓨터의 공연(지웠으면 undefined), server: 409의 답
// id: 새 공연에 쓸 id, titles: 이미 있는 제목들
const COPIED = " (다른 컴퓨터에서 수정)";
export function settle({ mine, server: { show: original }, id, titles }) {
  if (!original) return { do: "resend" }; // 서버에서 지웠다. 고친 쪽이 이긴다
  if (!canReceive(original, original.id)) return { do: "wait" };
  if (!mine) return { do: "take", original };
  const title = mine.title.endsWith(COPIED) ? mine.title : mine.title + COPIED;
  return { do: "both", copy: { ...mine, id, title: freeTitle(title, titles) }, original };
}

// 서버의 번호를 바탕으로 내 것을 다시 보낸다
export const noteRebased = (state, id, revision) => edit(state, id, { revision, sent: [], accepted: undefined });
export const noteReceived = (state, id, revision) => edit(state, id, { revision, unsent: false, removed: false, sent: [], accepted: undefined });
export const noteDropped = (state, id, revision) => edit(state, id, { revision, unsent: false, removed: true, sent: [] });

export function readSync(storage, key) {
  try {
    const state = JSON.parse(storage.getItem(key));
    return state !== null && typeof state === "object" && !Array.isArray(state) ? state : {};
  } catch {
    return {};
  }
}

export function writeSync(storage, key, state) {
  try {
    storage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

// 상태를 읽고 고치는 곳. 다른 탭도 고치므로 고칠 때마다 저장소를 다시 읽는다
// 저장소가 가득 차서 적지 못한 것은 들고 있다가 다음에 함께 적는다
export function syncBook(storage, key) {
  let unwritten = {};
  const read = () => ({ ...readSync(storage, key), ...unwritten });
  return {
    read,
    change(id, note) {
      const next = note(read());
      unwritten = writeSync(storage, key, next) ? {} : { ...unwritten, [id]: next[id] };
    },
  };
}
