// 대본. 붙여넣은 글을 대사로 나누고, 대사 막대를 다시 대본처럼 읽는다.
// 대본의 글은 따로 저장하지 않는다. 대사 막대가 곧 대본이다.
import { EPS, endOf, isRival, lineLength, membersOf, removeItem, tidy, totalOf } from "../flow/flow.js";
import { namesIn, noteKind } from "../flow/notes.js";
import { mixed, songsOf } from "../music/songs.js";
import { addPeople, editAct } from "../show/show.js";

const LONG = 12; // 이보다 긴 이름은 아는 배역이거나 되풀이될 때만 이름으로 본다
const nameUpTo = (length) => `[^:：()（）[\\].?!…"“”]{1,${length}}?`;
const ASIDE = "(?:[(（][^)）]*[)）])?"; // 이름 뒤의 (웃으며)
// 이름을 적는 방식들. [대괄호], 쌍점, 탭이나 여러 칸, 이름만 있는 줄, 한 칸
// 아는 배역(known)의 이름은 길거나 "Mr. Kim"처럼 점이 있어도 알아본다
function patternsFor(known) {
  const names = known.filter(Boolean).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const [marked, plainName] = [30, LONG].map((length) => [...names, nameUpTo(length)].join("|")); // 표시가 있는 방식은 긴 이름도 찾아본다
  return {
    BRACKET: new RegExp(`^\\[(${marked})\\]\\s*(${ASIDE})\\s*[:：]?\\s*(.+)$`),
    BRACKET_ALONE: new RegExp(`^\\[(${marked})\\]\\s*(${ASIDE})$`),
    // 쌍점 양쪽이 모두 숫자면 "10:30" 같은 시각이다
    COLON: new RegExp(`^(${marked})\\s*(${ASIDE})\\s*(?:(?<!\\d)[:：]|[:：](?!\\d))\\s*(.*)$`),
    GAP: new RegExp(`^(${plainName})(${ASIDE})(?:\\t|\\s{2,})\\s*(.+)$`),
    ALONE: new RegExp(`^(${plainName})\\s*(${ASIDE})$`),
  };
}
const SPACE = new RegExp(`^([^\\s:：()（）[\\].,?!…"“”]{1,12}?)(${ASIDE}) (.+)$`);

const PAGE_NUMBER = /^[-–—\s]*\d{1,4}(\s*\/\s*\d{1,4})?[-–—\s]*$/;
const INNER = /[(（[][^()（）[\]]*[)）\]]/g; // 안에 괄호가 더 없는 괄호
// 괄호를 안쪽부터 모두 지웠을 때 남는 말이 없으면 지문이다. "(웃으며) 잘 지냈어 (운다)"는 대사다
function isAside(text) {
  const left = text.replace(INNER, "").trim();
  return left === text.trim() ? false : left === "" || isAside(left);
}
const isOpenAside = (text) => /^[(（][^)）]*$/.test(text);

// ── 이름 없는 글이 대사인지 지문인지 짐작하기. 말끝을 본다 ──
const ENDED = /[.?!…)）"”]$/; // 문장이 끝난 줄
const SPOKEN_END = /([요죠어아야까]|구나|거든|[었겠있하]네|[었겠]군)$/; // "어디 가니?"는 물음표로 안다
const SPOKEN_WORD = /(^|\s)(나는|난|내가|나도|저는|제가|저도|우리는|우린|당신은|너는|넌|네가)(?=\s)/;
const SCENE = /^[-–—\s]*(제?\s*\d+\s*)?[막장]\s*([-–—.:]|$)/; // "제 2 막", "- 막 -", "1장. 거실"
const SONG = /^[#[(]?\s*M\s?-?\d+/i; // "M01 새벽의 노래 / 모두", "#M2. 재회". 노래 제목이다
const PAUSE = /^((긴|짧은|잠시) ?)?(사이|침묵|정적|암전)\.?$/;

// 괄호와 따옴표 속은 빼고, 말하듯 끝난 문장이나 "나는" 같은 말이 있으면 대사다
function isSpeech(text, names) {
  const bare = text.replace(INNER, " ").replace(/["“][^"”]*["”]/g, " ");
  return /[?!]/.test(bare) || SPOKEN_WORD.test(bare) || bare.split(/[.…]+| [-–—] /).some((part) => SPOKEN_END.test(part.trim()) && !names.some((n) => part.trim().endsWith(n))); // "흰옷의 민아."는 대사가 아니다
}

// "~한다", "~있다", "등장"으로 끝나는 글. "~했다"나 "~합니다"는 대사에도 흔해서 뺀다
function isAction(text) {
  const end = text.replace(/[.\s]+$/, "");
  if (/(있다|등장|퇴장)$/.test(end)) return true;
  return end.endsWith("다") && (end.charCodeAt(end.length - 2) - 0xac00) % 28 === 4; // 다 앞의 글자에 ㄴ 받침이 있다
}

// 대사 바로 다음 줄에 붙은 지문인지. 대사를 잘못 떼지 않게, 배역 이름으로 시작하거나 소리나 빛 이야기일 때만
const isStuckNote = (text, names) =>
  PAUSE.test(text) || (!isSpeech(text, names) && isAction(text) && (names.some((n) => n.length >= 2 && text.startsWith(n)) || noteKind(text) === "cue"));

const plain = (text) => text.replace(/\s/g, ""); // "민 수"와 "민수"는 같은 이름이다
const sameName = (known, name) => known === name || (name.length >= 2 && known.endsWith(name)); // "김민석"과 "민석"

// 줄에서 이름을 떼어 내는 함수(read)를 고른다. closed: 쌍점처럼 이름의 끝을 표시하는 방식인지. 대본 하나는 한 가지 방식으로 적으니, 가장 많이 맞는 방식만 쓴다
function chooseStyle(lines, known) {
  const isKnown = (name) => known.some((k) => sameName(plain(k), plain(name)));

  const repeated = (name, count) => isKnown(name) || count >= 2;
  const always = (name, count) => name.length <= LONG || repeated(name, count);

  function style(pattern, isName, closed = false) {
    const counts = new Map(); // 이름 → 나온 횟수
    for (const m of lines.map((l) => l.match(pattern)).filter(Boolean)) {
      counts.set(plain(m[1]), (counts.get(plain(m[1])) ?? 0) + 1);
    }
    const names = new Set([...counts.keys()].filter((name) => /[^\d\s]/.test(name) && isName(name, counts.get(name))));
    const read = (text) => {
      const m = text.match(pattern);
      return m && names.has(plain(m[1])) ? { name: m[1].trim(), text: `${m[2]} ${m[3] ?? ""}`.trim() } : null;
    };
    return { read, closed, hits: lines.filter(read).length };
  }

  const { BRACKET, BRACKET_ALONE, COLON, GAP, ALONE } = patternsFor(known);
  const styles = [
    style(BRACKET, always, true),
    style(BRACKET_ALONE, repeated),
    style(COLON, always, true),
    style(GAP, repeated),
    style(ALONE, repeated),
  ];
  const best = styles.reduce((top, s) => (s.hits > top.hits ? s : top));
  // 한 칸은 보통 글에도 흔해서, 다른 방식보다 두 배 넘게 맞을 때만 고른다
  const space = style(SPACE, (name, count) => isKnown(name) || count >= 3);
  return space.hits > best.hits * 2 ? space : best;
}

const JOIN = /[,，/·&]/; // "민수, 지영"처럼 여럿을 잇는 표시
// "민수, 지영"이나 "민수 지영"을 이름마다 나눈다. 빈칸은 나눈 말이 모두 아는 이름일 때만 이름 사이로 본다
export function splitNames(text, isKnown) {
  const names = text.split(JOIN).map((name) => name.trim()).filter(Boolean);
  return names.flatMap((name) => (!isKnown(name) && name.split(/\s+/).every(isKnown) ? name.split(/\s+/) : [name]));
}
const OPEN = "(（[<〈《【「『";
const CLOSE = ")）]>〉》】」』";
const oneOf = (marks) => `[${marks.replace(/[[\]]/g, "\\$&")}]`;

// chooseStyle이 못 떼는 이름을 떼는 함수. 노래에서 "(민수 지영)"처럼 되풀이되는 부르는 사람과,
// 사용자가 직접 추가한 이름(added)이다. added는 대본의 다른 이름과 적은 방식이 다르거나 앞뒤에 기호가 있어도 찾는다
// others: 이 대본에서 이미 아는 이름들. "(경비 / 민수)"처럼 함께 적힌다
function readerFor(added, others, lines) {
  const everyone = [...new Set([...added, ...others].map(plain))].filter(Boolean).sort((a, b) => b.length - a.length);
  if (everyone.length === 0) return () => null;
  const isAdded = (name) => added.some((one) => plain(one) === plain(name));
  const isKnown = (name) => everyone.some((one) => sameName(one, plain(name)));

  // 이름만 있는 줄의 이름들. "(경비)", "-경비-", "(경비 / 민수)". "경비!"는 부르는 말이다
  const alone = (line) => {
    const names = /[.?!…~]/.test(line) ? [] : splitNames(line.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""), isKnown);
    return names.length > 0 && names.every(isKnown) ? names : [];
  };
  const inBrackets = (line) => /^[(（]/.test(line);
  // 노래에서 부르는 사람을 이렇게 적는 대본인지. 바로 아래에 가사가 있는 줄이 세 번은 나와야 믿는다. 직접 추가한 이름이면 한 번이어도 된다
  const singers = lines.filter((line, i) => inBrackets(line) && lines[i + 1] && !inBrackets(lines[i + 1]) && alone(line).length > 0);
  const usesBrackets = singers.length >= 3 || lines.some((line) => inBrackets(line) && alone(line).some(isAdded));

  const one = `(?:${everyone.map((name) => [...name].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*")).join("|")})`;
  const pattern = new RegExp(`^[\\s#•·■□▶▷●○◆◇*※–—-]*(?:\\d+[.)]\\s*)?(${oneOf(OPEN)}?)\\s*(${one}(?:\\s*${JOIN.source}\\s*${one})*)\\s*?(${oneOf(CLOSE)}?)\\s*?(${ASIDE})(\\s*[:：;|]|\\s*[-–—]\\s|\\t|\\s{2,}|[,，./]|\\s|(?=["“])|(?<=${oneOf(CLOSE)})|$)\\s*(.*)$`);
  return (line) => {
    const names = alone(line);
    if (names.some(isAdded) || (usesBrackets && inBrackets(line) && names.length > 0)) return { name: names.join(", "), text: "" };
    const m = line.match(pattern);
    if (!m || Boolean(m[1]) !== Boolean(m[3]) || !splitNames(m[2], isKnown).some(isAdded)) return null;
    // 표시가 한 칸이나 쉼표뿐이면 "경비 문 쪽으로 걸어간다" 같은 지문일 수 있다
    const isWeak = !m[3] && /^[\s,，./]?$/.test(m[5]) && m[5] !== "\t";
    if (isWeak && (!(m[6] || m[4]) || (isAction(m[6]) && !isSpeech(m[6], everyone)))) return null;
    return { name: m[2], text: `${m[4]} ${m[6]}`.trim() };
  };
}

// 이 대본의 줄에서 이름과 말을 떼는 함수. 이름이 없는 줄이면 null. closed: 쌍점처럼 이름의 끝을 표시하는 방식인지
function readerOf(lines, known, added) {
  const { read, closed } = chooseStyle(lines, known);
  const readMore = readerFor(added, [...known, ...lines.map(read).filter(Boolean).flatMap((found) => found.name.split(JOIN))], lines);
  return { readName: (line) => read(line) ?? readMore(line), closed };
}
export const nameReader = (source, known, added) => readerOf(linesOf(source), known, added).readName;

// 맥이나 PDF에서 복사한 한글은 "ㅁㅣㄴ"처럼 나뉘어 있을 수 있어서 합친다
function linesOf(source) {
  const lines = source.normalize("NFC").split(/\r\n|\r|\n/).map((l) => l.trim());
  // 낱말 사이가 모두 두 칸인 PDF가 있다. 그러면 두 칸은 이름의 표시가 아니라 띄어쓰기라서 한 칸으로 줄인다
  const spaced = lines.filter((l) => l.includes(" "));
  const isWide = spaced.filter((l) => l.match(/ {2,}/g)?.length >= 2).length > spaced.length / 2;
  return isWide ? lines.map((l) => l.replace(/ {2,}/g, " ")) : lines;
}

// 쪽 번호로 보고 뺀 줄들. 숫자만 있는 대사일 수도 있어서 화면에 알려 준다
export const pageNumbers = (source) => linesOf(source).filter((line) => PAGE_NUMBER.test(line));

// 글 → [{ names: ["민수"], text: "어디 가?" }]. 이름이 없으면 지문이다. known: 이미 있는 배역의 이름. added: 그 가운데 사용자가 이 대본에 있다고 직접 적은 이름
export function parseScript(source, known = [], added = []) {
  const lines = linesOf(source);
  const spelled = new Map(known.map((name) => [plain(name), name])); // 띄어쓰기만 다르면 아는 이름이나 처음 나온 이름으로 적는다
  const spell = (name) => spelled.get(plain(name)) ?? spelled.set(plain(name), name).get(plain(name));
  const { readName, closed } = readerOf(lines, known, added);
  const names = [...new Set([...known, ...lines.map(readName).filter(Boolean).map((n) => n.name)])];
  const rows = [];
  let speaker = null; // 말하던 사람. 빈 줄이 나오면 끝난다
  let before = null; // 빈 줄 앞에서 말하던 사람. 장이 바뀌면 끝난다

  // 다른 줄과 묶지 않는 줄: 사이, 장 제목, 그 줄에서 끝나는 음향·조명
  const isAlone = (line) => PAUSE.test(line) || SCENE.test(line) || (ENDED.test(line) && !isSpeech(line, names) && noteKind(line, names) === "cue");

  // i번째 줄부터 이름 없이 이어지는 글을 모은다. isLast: 여기까지만 모을 줄. end는 마지막으로 모은 줄의 번호
  function gather(i, isLast = () => false) {
    const found = [];
    let end = i;
    for (let k = i; k < lines.length && lines[k] && (k === i || !(readName(lines[k]) || /^[(（]/.test(lines[k]) || SONG.test(lines[k]))); k += 1) {
      end = k;
      if (PAGE_NUMBER.test(lines[k])) continue;
      found.push(lines[k]);
      if (isLast(lines[k]) || isAlone(lines[k])) break;
      if (ENDED.test(lines[k]) && isAlone(lines[k + 1] ?? "")) break;
    }
    return { text: found.join(" "), end, count: found.length };
  }

  for (let i = 0; i < lines.length; i += 1) {
    const text = lines[i];
    const last = rows.at(-1);
    const waiting = speaker && last?.names === speaker && !last.text; // 이름만 나오고 대사는 아직
    if (!text) {
      if (!waiting) speaker = null;
      continue;
    }
    if (PAGE_NUMBER.test(text)) continue;

    const named = waiting && !closed ? null : readName(text); // 이름만 따로 적는 대본에서는, 이름 다음 줄이 이름처럼 보여도 대사다
    if (named) {
      speaker = named.name.split(JOIN).map((n) => n.trim()).filter(Boolean).map(spell);
      before = speaker;
      rows.push({ names: speaker, text: named.text });
    } else if (last && last.names.length === 0 && isOpenAside(last.text)) {
      last.text += ` ${text}`; // 여러 줄에 걸친 괄호
    } else if (SONG.test(text)) {
      rows.push({ names: [], text });
      before = speaker ?? before;
      speaker = null;
    } else if (waiting) {
      last.text = text;
    } else if (isAside(text) || (isOpenAside(text) && (!speaker || /[.?!…]$/.test(last.text)))) {
      rows.push({ names: [], text });
    } else if (speaker) {
      const next = gather(i, (line) => ENDED.test(line));
      if (ENDED.test(last.text) && isStuckNote(next.text, names)) {
        rows.push({ names: [], text: next.text });
        i = next.end;
      } else if (last.names === speaker) {
        last.text += ` ${text}`; // 줄이 잘린 대사
      } else {
        rows.push({ names: speaker, text });
      }
    } else {
      const next = gather(i);
      if (SCENE.test(text)) before = null;
      const nameLike = next.count > 1 && text.length <= 6 && !/\s/.test(text) && !ENDED.test(text); // 한 번만 나와서 못 알아본 이름일 수 있다
      if (before && !nameLike && isSpeech(next.text, names)) speaker = before;
      rows.push({ names: speaker ?? [], text: next.text });
      i = next.end;
    }
  }
  return rows.filter((row) => row.text);
}

// 쌍점 앞에 적지만 배역이 아닌 말
const HEADINGS = ["등장인물", "나오는사람", "나오는사람들", "인물", "장소", "곳", "시간", "때", "배경", "무대", "조명", "음악", "음향", "효과음", "제목", "작가", "연출", "줄거리"];

// 대본의 이름이 누구인지 짐작한다. 배역이나 그룹의 id, 머리말이면 "note"(지문), 없으면 "new"(새 배역)
export function guessOwner(show, name) {
  const everyone = [...show.groups, ...show.people];
  const same = everyone.find((o) => plain(o.name) === plain(name));
  if (same) return same.id;
  if (HEADINGS.includes(plain(name))) return "note";
  const similar = everyone.filter((o) => sameName(plain(o.name), plain(name)));
  return similar.length === 1 ? similar[0].id : "new";
}

// 직접 고른 것(chosen)이 있으면 그것을, 없으면 짐작한 것을 쓴다. 고른 뒤에 그 배역이나 그룹을 지웠을 수도 있다
export function ownerFor(show, name, chosen) {
  const exists = ["new", "note"].includes(chosen) || [...show.groups, ...show.people].some((o) => o.id === chosen);
  return exists ? chosen : guessOwner(show, name);
}

export const SURNAMES = "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허심노하곽성차주우구민나진지엄채원천방공현함변염추도석선설마길연위표명기반왕금옥육인맹제탁국은편용"; // "남학생", "여학생"이 있어서 남과 여는 뺐다

// full이 name과 같은 사람을 적은 이름인지. times: { 이름: 말하는 횟수 }
function isSamePerson(full, name, times) {
  const [a, b] = [plain(full), plain(name)];
  if (b.length >= 2 && a.length === b.length + 1 && a.endsWith(b)) return SURNAMES.includes(a[0]); // "김민수"와 "민수"
  if (a.length < 4 || a.length !== b.length || times[full] <= times[name]) return false;
  const [x, y] = [a, b].map((text) => [...text.normalize("NFD")]); // 글자를 첫소리, 홀소리, 받침으로 푼다
  const wrong = x.filter((sound, i) => sound !== y[i]);
  return x.length === y.length && wrong.length === 1 && /[\u1161-\u1175]/.test(wrong[0]); // 홀소리 하나만 다르다
}

// 이름마다 누구인지 정한다. 대본에 나온 다른 이름과 같은 사람이면 "as:그 이름"
// 고르지 않은 새 이름은 짐작한다. 직접 다른 이름에 묶은 이름으로는 짐작해 묶지 않아서, 서로를 가리키는 일이 없다
export function ownersFor(show, times, chosen) {
  const names = Object.keys(times);
  const pick = (name) => (chosen[name]?.startsWith("as:") ? chosen[name].slice(3) : null);
  const isPicked = (name) => pick(name) !== null && pick(name) !== name && names.includes(pick(name)) && pick(pick(name)) === null;
  return Object.fromEntries(names.map((name) => {
    if (isPicked(name)) return [name, chosen[name]];
    const owner = ownerFor(show, name, chosen[name]);
    if (owner !== "new" || chosen[name] === "new") return [name, owner];
    const same = names.filter((full) => !isPicked(full) && isSamePerson(full, name, times));
    return [name, same.length === 1 ? `as:${same[0]}` : "new"];
  }));
}

export const mainName = (name, owners) => (owners[name]?.startsWith("as:") ? mainName(owners[name].slice(3), owners) : name);

const NOTE_LENGTH = 1; // 지문은 말하는 시간이 없어서, 글이 길어도 짧게 둔다

// 대본을 장의 맨 뒤에 대사 막대로 이어 붙인다. rows의 kind는 사용자가 지문이나 음향·조명으로 정한 것이고, 없으면 짐작한다
// owners: { 이름: 배역이나 그룹의 id | "new" | "note"(지문) }
export function insertScript(show, actIndex, rows, owners, newId) {
  const added = Object.keys(owners).filter((name) => owners[name] === "new").map((name) => ({ id: newId(), name }));
  const idOf = (name) => added.find((p) => p.name === name)?.id ?? owners[name];
  const next = addPeople(show, added);

  let t = totalOf(show.acts[actIndex].items);
  const items = rows.flatMap((row) => {
    const ids = [...new Set(row.names.map(idOf))].filter((id) => id !== "note");
    const groups = next.groups.filter((g) => ids.includes(g.id));
    const people = ids.filter((id) => !groups.some((g) => g.id === id || g.memberIds.includes(id)));
    const speakers = [...groups.map((g) => ({ groupId: g.id, memberIds: g.memberIds })), ...people.map((personId) => ({ personId }))];

    const isNote = speakers.length === 0;
    const text = isNote && row.names.length > 0 ? `${row.names.join(", ")}: ${row.text}` : row.text;
    const line = { type: "line", t, d: isNote ? NOTE_LENGTH : lineLength(text), text };
    t += line.d;
    return (isNote ? [{ personId: null, kind: row.kind ?? noteKind(text, namesIn(next)) }] : speakers).map((who) => ({ id: newId(), ...line, ...who }));
  });
  return editAct(next, actIndex, (act) => ({ ...act, items: [...act.items, ...items] }));
}

const sameTime = (a, b) => Math.abs(a - b) < EPS;

// 막대들을 대본의 줄로 읽는다. [{ id, t, lines, moves }]. 이동은 그때 하던 대사의 줄에 붙는다
export function scriptRows(items) {
  const inOrder = [...items].sort((a, b) => a.t - b.t);
  const rows = [];
  for (const line of inOrder.filter((i) => i.type === "line")) {
    const together = rows.find((r) => sameTime(r.t, line.t) && r.lines[0].text === line.text); // 다 같이 하는 같은 말
    if (together) together.lines.push(line);
    else rows.push({ id: line.id, t: line.t, lines: [line], moves: [] });
  }

  const before = []; // 첫 대사보다 먼저 하는 이동
  for (const move of inOrder.filter((i) => i.type === "move")) {
    const started = rows.filter((r) => r.t <= move.t + EPS);
    const latest = started.filter((r) => sameTime(r.t, started.at(-1).t));
    const own = latest.find((r) => r.lines.some((l) => membersOf(l).some((id) => membersOf(move).includes(id))));
    (own ?? latest[0])?.moves.push(move) ?? before.push(move);
  }
  return before.length > 0 ? [{ id: before[0].id, t: before[0].t, lines: [], moves: before }, ...rows] : rows;
}

// 두 줄(id)과 그 사이의 줄들. 어느 쪽을 먼저 눌러도 같다. 되돌리기로 없어진 줄이면 빈 목록이다
export function rowsBetween(rows, from, to) {
  const ends = [from, to].map((id) => rows.findIndex((r) => r.id === id));
  return ends.includes(-1) ? [] : rows.slice(Math.min(...ends), Math.max(...ends) + 1);
}

// 대본의 줄들을 지운다. withMoves면 그 줄에 붙은 이동도 함께 지운다
export function removeRows(items, rows, withMoves, remove = removeItem) {
  const gone = rows.flatMap((row) => (withMoves ? [...row.lines, ...row.moves] : row.lines));
  return gone.reduce((rest, item) => remove(rest, item.id), items);
}

// 삭제하려고 고른 줄들. from은 Shift로 이어 고를 때의 첫 줄
export const NO_ROWS = { ids: [], from: null };

// 누르면 그 줄만, shift면 from부터 거기까지, toggle(⌘)이면 그 줄만 더하거나 뺀다
export function pickRows(rows, { ids, from }, id, { shift, toggle }) {
  if (toggle) return { ids: ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id], from: id };
  if (shift && from) return { ids: rowsBetween(rows, from, id).map((r) => r.id), from };
  return { ids: [id], from: id };
}

// ── 줄 사이에 넣기, 복사해서 붙이기 ──

// 대본의 한 줄(rowId) 바로 뒤에 새 글 막대들을 넣는다. null이면 맨 앞. 누구의 말이든 뒤의 것을 모두 민다
// 노래가 나오는 동안에는 박자가 먼저라서, 뒤를 밀지 않고 그 자리에 넣는다
export function insertAfter(items, rowId, added) {
  const rows = scriptRows(items);
  const row = rows.find((r) => r.id === rowId || r.lines.some((l) => l.id === rowId));
  const next = row ? rows.find((r) => r.t > row.t + EPS) : rows[0];
  const talked = row ? Math.max(row.t, ...row.lines.map(endOf)) : next?.t ?? 0;
  // 말이 끝나자마자 이어서 걷는 것까지 앞줄의 일이다
  const walked = (row?.moves ?? []).reduce((end, m) => (m.t >= talked - EPS && m.t <= end + EPS ? Math.max(end, endOf(m)) : end), talked);
  let at = Math.min(next?.t ?? Infinity, walked);
  at = Math.max(at, ...items.filter((i) => i.t < at - EPS && added.some((a) => isRival(a, i))).map(endOf)); // 같은 사람이 아직 말하는 중이면 끝난 뒤

  const songs = songsOf(items);
  if (songs.some((s) => s.t < at - EPS && endOf(s) > at + EPS)) return mixed.insertItems(items, added, at).items;
  const from = Math.min(next?.t ?? Infinity, ...songs.filter((s) => s.t >= at - EPS).map((s) => s.t));
  const by = Math.max(0, at + Math.max(...added.map((a) => a.d)) - from);
  return tidy([...items.map((i) => (i.t >= from - EPS ? { ...i, t: i.t + by } : i)), ...added.map((a) => ({ ...a, t: at }))]);
}

// 복사할 것. 이동은 그 사람이 선 자리에 매여 있어서 글만 복사한다
export const copiedLines = (items) => items.filter((i) => i.type === "line").sort((a, b) => a.t - b.t);

// 복사해 둔 글(copied)을 새 막대로 붙인다. where: { after: 그 줄의 뒤 } 또는 { at: 그때 }. 여러 줄이면 이어서 붙인다
// 그사이 지운 배역과 그룹의 글은 빼고, 남는 것이 없으면 null
export function pasteLines(show, actIndex, copied, where, newId) {
  const alive = copied.flatMap((line) => {
    const group = show.groups.find((g) => g.id === line.groupId);
    if (line.groupId ? !group : line.personId && !show.people.some((p) => p.id === line.personId)) return [];
    return [{ ...line, ...(group && { memberIds: group.memberIds }) }];
  });
  if (alive.length === 0) return null;
  let { items } = show.acts[actIndex];
  let { after } = where;
  const ids = [];
  for (const { lines } of scriptRows(alive)) {
    const added = lines.map((line) => ({ ...line, id: newId() }));
    items = after === undefined ? mixed.insertItems(items, added, where.at).items : insertAfter(items, after, added);
    after = added[0].id;
    ids.push(...added.map((a) => a.id));
  }
  return { items, ids };
}
