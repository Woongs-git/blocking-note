// 규칙이 나눈 대본을 AI가 검토할 때, 읽을 줄을 고르고 의심되는 줄을 짚는다. 확률을 내는 것은 lineModel.js다
import { splitNames } from "./script.js";
import { traceLines } from "./trace.js";

const KINDS = ["speech", "direction", "cue"]; // 모델이 답하는 차례
const SURE = 0.9; // 이보다 자신 없으면 짚지 않는다. 중간 채점에서 이 값으로 짚은 31줄 중 21줄이 진짜 실수였다

// 빈 줄을 빼고, 앞에 빈 줄이 있었는지를 gap으로 남긴다. 이름만 있는 줄은 빈 줄이 아니다
export function signed(lines) {
  let gap = true;
  return lines.flatMap((line) => {
    const isBlank = !line.text && !line.name;
    const found = isBlank ? [] : [{ ...line, gap }];
    gap = isBlank;
    return found;
  });
}

// 대본의 글 → 모델이 읽을 줄 [{ text, name, row, gap, key, isCut }]. row는 parseScript가 나눈 것의 번호
// key는 "몇 번째로 나온 그 글"이다. 다른 줄을 고쳐도 같아서, 사용자가 바꾼 것을 여기에 묶어 둔다
// isCut: 종이의 폭을 다 써서 문장 중간에 잘린 줄. 다음 줄은 이어지는 말이다
export function linesFor(source, known = [], added = []) {
  const times = new Map();
  const lines = signed(
    traceLines(source, known, undefined, added)
      .filter((line) => !line.text || line.row !== null) // 글이 있는데 row가 없으면 쪽 번호다
      .map(({ text, name, row }) => ({ text: text.replace(/ {2,}/g, " "), name, row })),
  );
  const lengths = lines.map((line) => line.text.length).sort((a, b) => a - b);
  const full = Math.max(20, lengths[Math.floor(lengths.length * 0.95)] * 0.7); // 짧은 노랫말끼리만 있을 때 잘렸다고 보지 않게 적어도 20자
  return lines.map((line) => {
    times.set(line.text, (times.get(line.text) ?? 0) + 1);
    return { ...line, key: `${times.get(line.text)}:${line.text}`, isCut: line.text.length >= full && !/[.?!…)）"”~∼]$/.test(line.text) };
  });
}

// 투표: 모델마다 낸 확률을 줄마다 평균 낸다
export const vote = (all) => all[0].map((chances, line) => chances.map((_, kind) => all.reduce((sum, each) => sum + each[line][kind], 0) / all.length));

// 사용자가 바꾼 것(changes)대로 덩어리를 나누고 잇는다
// changes: { 줄의 key: { kind, names } }. kind는 "speech", "direction", "cue"이거나, 윗줄에 잇는 "join"
// → [{ names, text, kind, at, isChanged }]. at은 lines의 번호들, kind는 사용자가 고른 지문이나 음향·조명
export function piecesOf(rows, lines, changes) {
  const pieces = [];
  rows.forEach((row, r) => {
    const at = lines.flatMap((line, i) => (line.row === r && line.text ? [i] : []));
    if (!at.some((i) => changes[lines[i].key])) return void pieces.push({ ...row, at, isChanged: false });
    at.forEach((i, n) => {
      const change = changes[lines[i].key];
      const names = change?.names ?? row.names;
      const kind = change && change.kind !== "speech" && change.kind !== "join" ? change.kind : undefined;
      const last = pieces.at(-1);
      const isSame = n > 0 && last?.kind === kind && last.names.join() === names.join();
      if (last && (change?.kind === "join" || isSame)) {
        pieces[pieces.length - 1] = { ...last, text: `${last.text} ${lines[i].text}`, at: [...last.at, i], isChanged: last.isChanged || Boolean(change) };
      } else {
        pieces.push({ names, text: lines[i].text, kind, at: [i], isChanged: Boolean(change) });
      }
    });
  });
  return pieces;
}

// 이 덩어리에서 AI가 권하는 것 [{ kind, at }]. kind: 지금 나뉜 종류
// 확신하는 줄이 하나라도 있으면, 같은 덩어리에서 AI의 답이 같은 줄도 함께 권한다. 노래 한 절이 토막 나지 않게
export function adviceFor(piece, lines, chances, kind) {
  if (piece.isChanged) return [];
  return KINDS.filter((k) => k !== kind).flatMap((k) => {
    const n = KINDS.indexOf(k);
    const at = [];
    for (const i of piece.at) {
      const isRest = kind === "speech" && piece.at.includes(i - 1) && lines[i - 1].isCut && !at.includes(i - 1); // 잘린 대사의 뒷부분만 떼지 않는다
      if (!lines[i].name && !isRest && chances[i][n] === Math.max(...chances[i])) at.push(i);
    }
    return at.some((i) => chances[i][n] >= SURE) ? [{ kind: k, at }] : [];
  });
}

const bare = (name) => name.replace(/[\s[\]()（）:：]/g, "");

// "[민수, 지영]"이나 "(지영)"처럼 이름만 적힌 글 → 아는 이름들. 모르는 말이 섞여 있으면 빈 목록. "김민수"는 "민수"로도 알아본다
function namesOnly(text, known) {
  const find = (name) => known.find((k) => bare(k) === bare(name)) ?? (bare(name).length >= 2 ? known.find((k) => bare(k).endsWith(bare(name))) : undefined);
  const found = splitNames(text, find).map(find);
  return found.every(Boolean) ? found : [];
}

// i번째 줄이 대사라면 누구의 말일지, 바로 앞에서 말하던 사람들의 이름. 없으면 빈 목록. known: 아는 이름 모두
export function speakerAt(i, lines, rows, changes, known, isPerson) {
  for (const line of lines.slice(0, i).reverse()) {
    const change = changes[line.key];
    // 이름이 적힌 줄만 믿는다. 이름만 있는 줄은 규칙이 버렸거나(row 없음), 괄호에 들어서 지문으로 보았다
    const isTag = line.row === null || (!line.name && /^[(（].*[)）]$/.test(line.text));
    const names = change?.names ?? (isTag ? namesOnly(line.name ?? line.text, known) : line.name ? rows[line.row].names : []);
    const people = names.filter(isPerson);
    if (people.length > 0) return people;
  }
  return [];
}
