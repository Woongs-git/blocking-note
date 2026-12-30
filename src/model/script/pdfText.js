// PDF에서 꺼낸 글자 조각을 줄로 모은다. PDF는 줄을 모르고, 조각마다 종이 위의 자리만 갖고 있다.
// 조각: { str, width, height, transform }. transform의 5, 6번째가 x, y이고 y는 위로 갈수록 크다

// 오른쪽 끝까지 찬 줄의 끝에 잠깐 붙이는 안 보이는 표시. joinPages가 없앤다
const CUT = "\u2060"; // 빈칸 없이 끝났다. 낱말 가운데서 끊긴 줄일 수 있다
const WHOLE = "\u2061"; // 빈칸으로 끝났다. 낱말 사이에서 끊긴 줄

const HIDDEN = 3; // 글자를 안 보이게 그리는 방식의 번호

// 눈에 보이는 글자만 남긴다. 필기 앱은 손글씨를 알아본 글자를 PDF에 숨겨 두는데, 틀린 것이 많고 대본도 아니다
// 조각에는 숨었는지가 적혀 있지 않아서, 숨길 때만 쓴 글꼴로 가려낸다
// 숨은 글자만 있는 쪽은 스캔한 종이의 글자를 알아본 것이라서 그대로 둔다
export function seenText(items, { fnArray, argsArray }, OPS) {
  const shown = []; // 그린 차례대로 [{ font, text, isHidden }]
  const saved = [];
  let now = { font: null, isHidden: false };
  fnArray.forEach((fn, i) => {
    const args = argsArray[i];
    if (fn === OPS.save) saved.push(now);
    else if (fn === OPS.restore) now = saved.pop() ?? now;
    else if (fn === OPS.setTextRenderingMode) now = { ...now, isHidden: args[0] === HIDDEN };
    else if (fn === OPS.setFont) now = { ...now, font: args[0] };
    else if (fn === OPS.showText) shown.push({ ...now, text: args[0].map((g) => g?.unicode ?? "").join("") });
  });
  const visible = new Set(shown.filter((s) => !s.isHidden && s.text.trim()).map((s) => s.font));
  const hidden = new Set(visible.size > 0 ? shown.filter((s) => s.isHidden && !visible.has(s.font)).map((s) => s.font) : []);
  return {
    pieces: items.filter((item) => item.str !== undefined && !hidden.has(item.fontName)),
    drawn: shown.filter((s) => !hidden.has(s.font)).map((s) => s.text).join(""),
  };
}

// 조각마다 바로 뒤에 빈칸이 그려져 있는지(spaced) 적는다. pdf.js는 줄 끝의 빈칸을 버려서, 종이에 그려진 글자(drawn)와 나란히 읽어 찾는다
export function markCuts(pieces, drawn) {
  const source = drawn.normalize("NFKC").replace(/[\u0000-\u001F]/g, " ");
  const marked = [];
  let at = 0;
  for (const piece of pieces) {
    for (const letter of piece.str.normalize("NFKC").replace(/[\s\u0000-\u001F]/g, "")) {
      while (/\s/.test(source[at] ?? "")) at += 1;
      if (!source.startsWith(letter, at)) return pieces; // 두 글이 다르면 믿을 수 없다
      at += letter.length;
    }
    marked.push({ ...piece, spaced: /\s/.test(source[at] ?? "") });
  }
  return marked;
}

// 줄마다 붙일 표시. 오른쪽 끝을 맞춘 줄이 셋 이상일 때, 그 줄 가운데 글자로 끝난 줄에만 붙인다
function endMarks(rows) {
  const last = rows.map((row) => row.words.reduce((a, b) => (b.end > a.end ? b : a)));
  const full = last.map(({ end }) => last.filter((w) => Math.abs(w.end - end) < 1)).reduce((a, b) => (b.length > a.length ? b : a), []);
  return last.map((w) => {
    if (full.length < 3 || !full.includes(w) || w.spaced === undefined || !/[\p{L}\d]\s*$/u.test(w.text)) return "";
    return w.spaced ? WHOLE : CUT;
  });
}

export function pageLines(pieces) {
  const words = pieces
    .map((p) => ({ ...p, str: p.str.replace(/[\u0000-\u001F]/g, " ") })) // 어떤 PDF는 빈칸을 안 보이는 기호로 적는다
    .filter((p) => p.str.trim() && Math.abs(p.transform[1]) < 0.01) // 비스듬한 글자는 워터마크다
    .map((p) => ({ text: p.str, x: p.transform[4], y: p.transform[5], end: p.transform[4] + p.width, size: p.height || Math.abs(p.transform[3]), spaced: p.spaced }))
    .sort((a, b) => b.y - a.y);

  const rows = []; // 높이가 거의 같으면 한 줄
  for (const word of words) {
    const row = rows.at(-1);
    if (row && row.y - word.y < Math.max(row.size, word.size) / 2) row.words.push(word);
    else rows.push({ y: word.y, size: word.size, words: [word] });
  }

  const steps = rows.slice(1).map((row, i) => rows[i].y - row.y);
  const usual = [...steps].sort((a, b) => a - b)[Math.floor((steps.length - 1) / 2)]; // 보통 줄 간격(가운데 값)
  const marks = endMarks(rows);
  const lines = rows.map((row, i) => joinWords(row.words) + marks[i]);
  return lines.flatMap((line, i) => (i > 0 && steps[i - 1] > usual * 1.6 ? ["", line] : [line]));
}

function joinWords(words) {
  const inOrder = [...words].sort((a, b) => a.x - b.x);
  return inOrder
    .map((word, i) => {
      if (i === 0) return word.text;
      const before = inOrder[i - 1];
      const gap = (word.x - before.end) / word.size; // 글자 크기의 몇 배만큼 떨어졌나
      if (gap > 1.5) return `\t${word.text}`; // 이름 칸과 대사 칸 사이
      const spaced = /\s$/.test(before.text) || /^\s/.test(word.text);
      return gap > 0.15 && !spaced ? ` ${word.text}` : word.text;
    })
    .join("")
    .trim();
}

// 끊긴 줄과 다음 줄 사이. 다음 줄이 이름이나 괄호로 시작하면 잇지 않는다
const CUT_LINE = new RegExp(`${CUT}\\n(?=[\\p{L}\\d])(?![^\\n]*[:：\\t])`, "gu");

const HEADING = /^[-–—\s]*(제\s*)?\d+\s*[막장](?=[\s\-–—.:]|$)/; // "제2막", "3장. 거실"

// 글자가 없는 쪽의 번호. first는 첫 쪽의 번호. 그림(스캔)이라서 읽지 못한 쪽일 수 있다
export const emptyPages = (pages, first) => pages.flatMap((page, i) => (page.some(Boolean) ? [] : [first + i]));

// 쪽들을 잇는다. 쪽마다 맨 위나 맨 아래에 되풀이되는 글(제목, 쪽 번호)은 뺀다. 숫자만 다른 것도 같은 글로 본다
// 장 제목("1장")은 앞 쪽과 다르면 남긴다. 이름만 따로 적은 대본에서는 배역 이름도 되풀이된다. 아는 이름(names)이거나 쪽 가운데에도 나오는 줄은 남긴다
export function joinPages(pages, names = []) {
  const tight = (line) => line.replace(/\s/g, "");
  const spoken = new Set([...names, ...pages.flatMap((page) => page.slice(1, -1))].map(tight));
  const plain = (line) => (line ?? "").replace(/\d+/g, "#");
  const repeats = (at) => {
    const lines = pages.map((page) => plain(page.at(at)));
    const heading = (line) => line?.match(HEADING)?.[0];
    const isNew = (line, n) => heading(line) !== undefined && heading(line) !== heading(pages[n - 1]?.at(at));
    return (line, n) => !isNew(line, n) && pages.length >= 2 && line && !/[:：]/.test(line) && !spoken.has(tight(line)) && lines.filter((l) => l === plain(line)).length > pages.length / 2;
  };
  const [isHeader, isFooter] = [repeats(0), repeats(-1)];
  const text = pages
    .map((page, n) => page.filter((line, i) => !(i === 0 && isHeader(line, n)) && !(i === page.length - 1 && isFooter(line, n))))
    .map((page) => page.slice(page.findIndex(Boolean), page.findLastIndex(Boolean) + 1)) // 위아래에 남은 빈 줄
    .flat()
    .join("\n");
  // 빈칸으로 끝난 줄이 다섯에 하나도 안 되면, 줄 끝의 빈칸을 그리지 않는 PDF라서 끊긴 줄을 알 수 없다
  const count = (mark) => text.split(mark).length - 1;
  const joined = count(WHOLE) * 4 >= count(CUT) ? text.replace(CUT_LINE, "") : text;
  return joined.replace(/[\u2060\u2061]/g, "");
}

// 가져온 글(added)을 대본 칸의 글(current)에 넣는다. last는 전에 가져온 글. 직접 적거나 고친 글이 있으면 지우지 않고 뒤에 잇는다
export const addPdfText = (current, last, added) => (current.trim() && current !== last ? `${current.trimEnd()}\n\n${added}` : added);

// 대본 창의 글과, PDF에서 가져온 기록 { before, after, added }의 목록. 기록이 있어야 잘못 가져온 글을 뺄 수 있다
export function takePdfText({ text, imports }, added) {
  const after = addPdfText(text, imports.at(-1)?.added ?? "", added);
  return { text: after, imports: [...imports, { before: text, after, added }] };
}

// 마지막으로 가져온 글을 뺀다. 그 뒤에 직접 적은 글은 남기고, 가져온 글을 고쳐서 못 찾으면 가져오기 전으로 돌아간다
export function dropPdfText({ text, imports }) {
  const { before, after, added } = imports.at(-1);
  const rest = imports.slice(0, -1);
  if (text === after) return { text: before, imports: rest };
  const at = text.lastIndexOf(added);
  const left = at < 0 ? before : [text.slice(0, at).trimEnd(), text.slice(at + added.length).trimStart()].filter(Boolean).join("\n\n");
  return { text: left, imports: rest.filter((one) => left.includes(one.added)) };
}

// 글자표가 없는 PDF는 글자 대신 알 수 없는 기호가 나온다
export function isUnreadable(text) {
  const letters = [...text.replace(/\s/g, "")];
  const broken = letters.filter((c) => /[\uE000-\uF8FF\uFFFD]/.test(c));
  return broken.length > letters.length * 0.2;
}
