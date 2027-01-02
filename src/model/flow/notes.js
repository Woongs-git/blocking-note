// 아무도 말하지 않는 글(kind)을 나눈다
// "direction"은 지문(사람이 하는 일), "cue"는 음향·조명(소리나 빛이 하는 일)
import { flowing, lineLength, membersOf } from "./flow.js";

export const NOTE_KINDS = { direction: "지문", cue: "음향·조명" };

// 막대에 적는 주인. 배역이면 { personId }
export const groupOwner = ({ id, memberIds }) => ({ groupId: id, memberIds });
export const noteOwner = (kind) => ({ personId: null, kind });

const CUES = [
  /음악|음향|효과음|반주|서곡|간주|배경음|BGM/i,
  /조명|암전|명전|페이드|스포트라이트|번개|천둥/,
  /(^|[^a-z0-9])M\s?-?\d+/i, // M1, M-2 같은 음악 번호
  /(종|벨|총|빗|바람|파도|사이렌|박수) ?소리|소리[가만]? ?(들리|들린|난다|나고|울)|벨이 ?울/, // "소리를 지른다"는 사람이 하는 일이다
  /무대[^.]*(밝아|어두워)|^[\s(（[]*((서서히|천천히|점점|갑자기) *)?(밝아|어두워)/, // "표정이 어두워진다"는 사람이 하는 일이다
  /막이? ?(오른|오르|내린|내리|열린|닫힌)/,
];

// 글을 읽고 짐작한다. names: 배역과 그룹의 이름. 이름이 나오면 음악이 흘러도 사람이 하는 일로 본다
export function noteKind(text, names = []) {
  if (names.some((name) => name.length >= 2 && text.includes(name))) return "direction";
  return CUES.some((cue) => cue.test(text)) ? "cue" : "direction";
}

export const namesIn = (show) => [...show.groups, ...show.people].map((o) => o.name);

export const isNote = (item) => item.type === "line" && membersOf(item).length === 0;

// 나누기 전에 적은 공연을 열 때, 아직 나누지 않은 글만 나눈다
export function fillKinds(show) {
  const names = namesIn(show);
  const fill = (item) => (isNote(item) && !Object.hasOwn(NOTE_KINDS, item.kind) ? { ...item, kind: noteKind(item.text, names) } : item);
  return { ...show, acts: show.acts.map((act) => ({ ...act, items: act.items.map(fill) })) };
}

// 글 막대(대사, 지문, 음향·조명)를 옮길 수 있는 곳들 { name, owner }. 지금 있는 줄은 뺀다
export function placesFor(show, item) {
  const kinds = Object.entries(NOTE_KINDS).map(([kind, name]) => ({ name, owner: noteOwner(kind) }));
  const people = show.people.map((p) => ({ name: `${p.name}의 대사`, owner: { personId: p.id } }));
  const groups = show.groups.map((g) => ({ name: `${g.name}의 대사`, owner: groupOwner(g) }));
  const isHere = ({ owner }) => (isNote(item) ? owner.kind === item.kind : item.groupId ? owner.groupId === item.groupId : owner.personId === item.personId);
  return [...kinds, ...people, ...groups].filter((place) => !isHere(place));
}

// 글 막대를 다른 줄로 옮긴다. owner: placesFor가 준 옮길 곳
// at: 새로 시작할 때. 없으면 그대로 둔다. 거기 있던 막대와 겹치면 그 막대를 뒤로 민다. 대사가 되면 말할 만큼 길어진다
export function moveNote(items, id, owner, way = flowing, at = items.find((i) => i.id === id).t) {
  const { t, d, text } = items.find((i) => i.id === id);
  const placed = way.moveItem(items.map((i) => (i.id === id ? { id, type: "line", ...owner, t, d, text } : i)), id, at);
  if (owner.kind || lineLength(text) <= d) return placed;
  const longer = { ...placed.items.find((i) => i.id === id), d: lineLength(text) };
  return { ...placed, items: way.replaceItems(placed.items, [longer]).items };
}
