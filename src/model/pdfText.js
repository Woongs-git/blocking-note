// PDF에서 꺼낸 글자 조각을 줄로 모은다. PDF는 줄을 모르고, 조각마다 종이 위의 자리만 갖고 있다.
// 조각: { str, width, height, transform }. transform의 5, 6번째가 x, y이고 y는 위로 갈수록 크다

export function pageLines(pieces) {
  const words = pieces
    .map((p) => ({ ...p, str: p.str.replace(/[\u0000-\u001F]/g, " ") })) // 어떤 PDF는 빈칸을 안 보이는 기호로 적는다
    .filter((p) => p.str.trim() && Math.abs(p.transform[1]) < 0.01) // 비스듬한 글자는 워터마크다
    .map((p) => ({ text: p.str, x: p.transform[4], y: p.transform[5], end: p.transform[4] + p.width, size: p.height || Math.abs(p.transform[3]) }))
    .sort((a, b) => b.y - a.y);

  const rows = []; // 높이가 거의 같으면 한 줄
  for (const word of words) {
    const row = rows.at(-1);
    if (row && row.y - word.y < Math.max(row.size, word.size) / 2) row.words.push(word);
    else rows.push({ y: word.y, size: word.size, words: [word] });
  }

  const steps = rows.slice(1).map((row, i) => rows[i].y - row.y);
  const usual = [...steps].sort((a, b) => a - b)[Math.floor((steps.length - 1) / 2)]; // 보통 줄 간격(가운데 값)
  return rows.flatMap((row, i) => (i > 0 && steps[i - 1] > usual * 1.6 ? ["", joinWords(row.words)] : [joinWords(row.words)]));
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

// 쪽들을 잇는다. 쪽마다 맨 위나 맨 아래에 되풀이되는 글(제목, 쪽 번호)은 뺀다. 숫자만 다른 것도 같은 글로 본다
// 이름만 따로 적은 대본에서는 배역 이름도 되풀이된다. 아는 이름(names)이거나 쪽 가운데에도 나오는 줄은 남긴다
export function joinPages(pages, names = []) {
  const tight = (line) => line.replace(/\s/g, "");
  const spoken = new Set([...names, ...pages.flatMap((page) => page.slice(1, -1))].map(tight));
  const plain = (line) => (line ?? "").replace(/\d+/g, "#");
  const repeats = (at) => {
    const lines = pages.map((page) => plain(page.at(at)));
    return (line) => pages.length >= 2 && line && !/[:：]/.test(line) && !spoken.has(tight(line)) && lines.filter((l) => l === plain(line)).length > pages.length / 2;
  };
  const [isHeader, isFooter] = [repeats(0), repeats(-1)];
  return pages
    .map((page) => page.filter((line, i) => !(i === 0 && isHeader(line)) && !(i === page.length - 1 && isFooter(line))))
    .map((page) => page.slice(page.findIndex(Boolean), page.findLastIndex(Boolean) + 1)) // 위아래에 남은 빈 줄
    .flat()
    .join("\n");
}

// 가져온 글(added)을 대본 칸의 글(current)에 넣는다. last는 전에 가져온 글. 직접 적거나 고친 글이 있으면 지우지 않고 뒤에 잇는다
export const addPdfText = (current, last, added) => (current.trim() && current !== last ? `${current.trimEnd()}\n\n${added}` : added);

// 글자표가 없는 PDF는 글자 대신 알 수 없는 기호가 나온다
export function isUnreadable(text) {
  const letters = [...text.replace(/\s/g, "")];
  const broken = letters.filter((c) => /[\uE000-\uF8FF\uFFFD]/.test(c));
  return broken.length > letters.length * 0.2;
}
