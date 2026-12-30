// 스캔 앱은 손글씨도 글자로 읽어 PDF에 숨겨 둔다. 그런 글자는 크기가 제각각이고 가로세로 비율도 다르다
const FEWEST = 8; // 똑같은 크기의 글자가 이만큼은 있어야 인쇄된 글로 본다
const sizeOf = (item) => item.height.toFixed(3);
const isEven = ({ transform: [wide, , , tall] }) => Math.abs(wide - tall) < 0.001 * tall;

// pages: 쪽마다 getTextContent의 items
export function printedOnly(pages) {
  const letters = new Map();
  for (const item of pages.flat().filter((i) => i.str.trim() && isEven(i))) letters.set(sizeOf(item), (letters.get(sizeOf(item)) ?? 0) + item.str.trim().length);
  return pages.map((items) => items.filter((i) => !i.str.trim() || (isEven(i) && letters.get(sizeOf(i)) >= FEWEST)));
}
