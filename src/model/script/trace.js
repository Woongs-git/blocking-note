// 앱의 규칙(parseScript)은 여러 줄을 한 덩어리로 묶어 답한다. 원문의 줄마다 규칙이 무엇으로 보았는지 되짚는다
import { noteKind } from "../flow/notes.js";
import { guessOwner, nameReader, pageNumbers, parseScript } from "./script.js";

const plain = (text) => text.replace(/[\s[\]:：]/g, ""); // 규칙이 떼는 것들을 빼고 견준다
const tagOf = (names) => plain(names.join("")); // ["민수", "지영"] → "민수지영"
const plainTag = (text) => plain(text).replace(/[,，/·&]/g, "");

// 줄의 앞에서 이름표를 뗀 나머지 글. 이름표가 없으면 null
function withoutTag(line, names) {
  const tag = tagOf(names).replace(/[,，/·&]/g, "");
  if (!tag) return null;
  for (let end = 1; end <= line.length; end += 1) {
    const found = plainTag(line.slice(0, end));
    if (found === tag) return line.slice(end).replace(/^[\s\]:：,，]+/, "").replace(/^([(（][^)）]*[)）])\s*[:：]\s*/, "$1 ");
    if (!tag.startsWith(found)) return null;
  }
  return null;
}

// 원문 → 줄마다 { raw, text, name, kind, row }. name은 그 줄에 적힌 이름표, row는 규칙이 묶은 덩어리의 번호
// 빈 줄과 쪽 번호처럼 규칙이 쓰지 않은 줄은 kind와 row가 null이다
// added: 사용자가 직접 추가한 이름
export function traceLines(source, known = [], parse = parseScript, added = []) {
  const rows = parse(source, known, added);
  const readName = nameReader(source, known, added);
  const show = { groups: [], people: known.map((name) => ({ id: name, name })) };
  const names = [...new Set(rows.flatMap((row) => row.names))];
  const owners = Object.fromEntries(names.map((name) => [name, guessOwner(show, name)]));
  const everyone = [...known, ...names.filter((name) => owners[name] === "new")]; // 확인 화면(ScriptDialog)과 같게
  const isNote = (row) => row.names.every((name) => owners[name] === "note");
  const kinds = rows.map((row) => (isNote(row) ? noteKind(row.text, everyone) : "speech"));

  let at = 0; // 읽고 있는 덩어리
  let rest = plain(rows[0]?.text ?? ""); // 그 덩어리에서 아직 줄을 찾지 못한 글
  let isNew = true; // 덩어리의 첫 줄을 찾는 중

  return source.normalize("NFC").split(/\r\n|\r|\n/).map((raw, i, all) => {
    const line = raw.trim();
    const unused = { raw, text: line, name: null, kind: null, row: null };
    if (!plain(line) || pageNumbers(line).length > 0) return unused;
    if (!isNew && !rest) {
      at += 1;
      rest = plain(rows[at]?.text ?? "");
      isNew = true;
    }
    const row = rows[at];
    const found = { raw, kind: kinds[at], row: at };
    const own = readName(line)?.text ?? null;
    const isOwn = row && isNew && own !== null && row.names.length > 0 && rest.startsWith(plain(own));
    const said = isOwn ? own : row && isNew ? withoutTag(line, row.names) : null;
    // 규칙이 이름만 있는 줄을 못 알아보고 대사에 넣었으면, 덩어리에 그 줄과 다음 줄이 나란히 있다
    const isKept = said === "" && rest.startsWith(plain(line) + plain(all[i + 1] ?? ""));
    if (said !== null && !isKept && rest.startsWith(plain(said))) {
      rest = rest.slice(plain(said).length);
      isNew = !plain(said); // 이름만 있는 줄이면 말은 다음 줄부터다
      return { ...found, text: said, name: row.names.join(", ") };
    }
    if (row && rest.startsWith(plain(line))) {
      rest = rest.slice(plain(line).length);
      isNew = false;
      return { ...found, text: line, name: null };
    }
    // 이름만 있고 말이 없으면 규칙이 버린다
    if (own === "") return { ...unused, text: "", name: line };
    if ([...known, ...names].some((name) => plain(name) === plain(line))) return { ...unused, text: "", name: line };
    throw new Error(`${i + 1}번째 줄을 규칙의 답과 맞추지 못함`); // 대본의 글은 적지 않는다
  });
}
