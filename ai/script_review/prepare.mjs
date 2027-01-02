// 옛 희곡의 글을 줄마다 { raw, text, name, label }로 바꾼다. 확실한 줄에만 정답(label)을 적는다
// 실행: node ai/script_review/prepare.mjs  (ai/data/sources.json을 읽어 ai/data/works에 쓴다. 화면에는 개수만 나온다)
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const FEWEST = 50; // 이름 있는 줄이 이보다 적은 작품은 쓰지 않는다

// 파일의 바이트 → 정리한 글
export function clean(bytes) {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("euc-kr").decode(bytes); // 옛 한글 저장 방식(cp949)
  }
  return text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))) // 위키문헌의 &#32; 같은 표시
    .replace(/\u200b|\[편집\]/g, "")
    .replace(/[\u4e00-\u9fff\uf900-\ufaff]+[^\S\n]*(\n?)\s*\[([가-힣\s]+)\]/g, "$1$2"); // 社長[사장] → 사장
}

// 괄호를 안쪽부터 지웠을 때 남는 말이 없는 줄. "(웃으며) 그래 (운다)"는 아니다
function isAside(text) {
  const left = text.replace(/[(（][^()（）]*[)）]/g, "").trim();
  return left !== text && (left === "" || isAside(left));
}

// 줄 맨 앞의 배역 이름. "가람"은 "가  람"도 찾는다. 뒤에 쌍점, 괄호, 빈칸이 와야 이름이다
function namePattern(names) {
  const spaced = (name) => [...name].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*");
  const any = [...names].sort((a, b) => b.length - a.length).map((name) => `(${spaced(name)})`).join("|");
  return new RegExp(`^(?:${any})(?:\\s*([(（][^)）]*[)）])?\\s*[:：]|(?=[(（])(?![(（][^)）]*[)）][가-힣])|\\s+|$)\\s*(.*)$`);
}

// 글 → 줄. indent: 지문을 들여 쓴 칸 수, wrap: 잘린 대사의 다음 줄을 들여 쓴 칸 수. 그만큼 들어간 줄의 이름은 대사의 표시가 아니다
export function toLines(source, names, { indent = Infinity, wrap = Infinity } = {}) {
  const sorted = [...names].sort((a, b) => b.length - a.length);
  const pattern = names.length > 0 ? namePattern(names) : null;
  return source.split("\n").map((line) => {
    const text = line.trim();
    const depth = line.length - line.trimStart().length;
    const found = pattern && text.match(pattern);
    const name = found && sorted[found.slice(1, -2).findIndex(Boolean)];
    if (name && (depth < Math.min(indent, wrap) || name.endsWith("소리"))) { // "가람의 소리"는 무대 밖의 대사다
      const said = [found.at(-2), found.at(-1)].filter(Boolean).join(" ");
      return { raw: `${name}: ${said}`, text: said, name, label: said ? "speech" : null };
    }
    const isNote = text && (isAside(text) || depth >= indent); // 지문인지 음향·조명인지는 나중에 나눈다
    return { raw: text, text, name: null, label: isNote ? "note" : null };
  });
}

// 이름 뒤에 탭이 있거나 이름이 대괄호에 든 대본(PDF로 받은 요즘 대본)의 글 → 줄. "민수 등장."은 이름으로 보지 않는다
// loose: 뒤에 탭 대신 빈칸이 와도 이름인 것. "방송(E)"처럼 적힌 그대로 쓴다
export function markedLines(source, names, loose = []) {
  return source.split("\n").map((line) => {
    const raw = line.trim();
    const head = loose.find((name) => raw.startsWith(`${name} `));
    if (head) line = raw.replace(`${head} `, `${head}\t`);
    // 이름만 있는 줄은 그 이름의 노랫말이 다음 줄부터 이어진다
    const [, inside, before, said] = line.trimStart().match(/^(?:\[([^\]]+)\]|([^\t]+)(?=\t|$))\s*(.*)$/) ?? [];
    const outside = (inside ?? before ?? "").replace(/[(（][^)）]*[)）]/g, "").trim(); // 완(E) → 완
    const tag = (outside || (before ?? "").replace(/[()（）]/g, "")).split(/[,，/·&]/).map((name) => name.trim());
    if (!tag.every((name) => names.includes(name))) return { raw, text: raw, name: null, label: null };
    return { raw, text: said.trim(), name: tag.join(", "), label: said.trim() ? "speech" : null };
  });
}

// 사람이나 Claude가 읽고 정한 정답을 줄에 적는다. labels: [{ line, text, label }]. line은 0부터 센다
export function applyLabels(lines, labels) {
  const done = [...lines];
  for (const { line, text, label } of labels) {
    if (lines[line]?.text !== text) throw new Error(`${line + 1}번째 줄의 글이 정답을 적을 때와 다름`); // 줄이 밀리면 틀린 정답이 된다
    done[line] = { ...lines[line], label, by: "claude" };
  }
  return done;
}

// 지어낸 장면들의 글 → 작품들. "# 제목", "~ 음향·조명", "- 지문", "이름: 대사", "+ 이름 없는 대사", "이름:"
export function madeUpWorks(source) {
  const works = [];
  source.split("\n").forEach((line, i) => {
    const [, mark, text] = line.match(/^([#~+-]) (.+)$/) ?? [];
    const [, name, said] = line.match(/^([^#~+:-][^:]*):(?: (.+))?$/) ?? [];
    if (mark === "#") works.push({ title: `지어낸 장면: ${text}`, author: "Claude", madeUp: true, names: [], lines: [] });
    else if (mark) works.at(-1).lines.push({ raw: text, text, name: null, label: { "~": "cue", "-": "direction", "+": "speech" }[mark] });
    else if (name) {
      if (!works.at(-1).names.includes(name)) works.at(-1).names.push(name);
      works.at(-1).lines.push({ raw: line, text: said ?? "", name, label: said ? "speech" : null }); // 이름만 있으면 노랫말이 다음 줄부터
    } else if (!line.trim()) works.at(-1)?.lines.push({ raw: "", text: "", name: null, label: null });
    else throw new Error(`지어낸 장면의 ${i + 1}번째 줄에 표시가 없음`);
  });
  return works;
}

const counts = (lines) =>
  Object.entries({ speech: "대사", direction: "지문", cue: "음향·조명", skip: "뺌", note: "안 나눔", null: "모름" })
    .map(([label, name]) => `${name} ${lines.filter((l) => l.text && String(l.label) === label).length}`).join(", ");

// 시험용 요즘 대본. ai/private/sources.json: { 별명: { start: 배역표 다음 줄, names } }. 화면에는 별명과 개수만 낸다
function readPrivate() {
  const at = (path) => new URL(`../private/${path}`, import.meta.url);
  for (const [id, { start, names, loose }] of Object.entries(JSON.parse(readFileSync(at("sources.json"), "utf8")))) {
    const source = clean(readFileSync(at(`raw/${id}.txt`))).split("\n").slice(start).join("\n");
    const labels = at(`labels/${id}.json`);
    const lines = applyLabels(markedLines(source, names, loose), existsSync(labels) ? JSON.parse(readFileSync(labels, "utf8")) : []);
    writeFileSync(at(`${id}.json`), JSON.stringify({ title: id, names, lines }));
    console.log(`${id}: ${counts(lines)}`);
  }
}

function main() {
  const at = (path) => new URL(`../data/${path}`, import.meta.url);
  const save = (work) => writeFileSync(at(`works/${work.title}.json`), JSON.stringify(work));
  rmSync(at("works"), { recursive: true, force: true }); // 빠진 작품의 옛 결과가 남지 않게
  mkdirSync(at("works"));
  for (const { file, from = 1, to, indent, wrap, ...work } of JSON.parse(readFileSync(at("sources.json"), "utf8"))) {
    const source = clean(readFileSync(at(`raw/${file}`))).split("\n").slice(from - 1, to).join("\n"); // from, to: 배역표와 출처를 뺀 줄 번호
    const labels = at(`labels/${work.title}.json`);
    const lines = applyLabels(toLines(source, work.names, { indent, wrap }), existsSync(labels) ? JSON.parse(readFileSync(labels, "utf8")) : []);
    const isEnough = lines.filter((l) => l.name && l.label === "speech").length >= FEWEST;
    if (isEnough) save({ ...work, lines });
    console.log(`${work.title}: ${counts(lines)}${isEnough ? "" : " → 뺌"}`);
  }
  const madeUp = existsSync(at("made-up.txt")) ? madeUpWorks(readFileSync(at("made-up.txt"), "utf8")) : [];
  madeUp.forEach(save);
  console.log(`지어낸 장면 ${madeUp.length}개: ${counts(madeUp.flatMap((work) => work.lines))}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.argv[2] === "private" ? readPrivate() : main();
