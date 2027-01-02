// PDF 대본을 앱과 같은 방법으로 글로 바꾼다. node ai/script_review/pdf.mjs <pdf> <txt> [printed]. printed면 손글씨를 잘못 읽은 글자를 뺀다. 화면에는 대본의 글을 내지 않는다
import { readFileSync, writeFileSync } from "node:fs";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { printedOnly } from "./printed.mjs";
import { emptyPages, isUnreadable, joinPages, markCuts, pageLines } from "../../src/model/script/pdfText.js";

const [from, to, mode] = process.argv.slice(2);
const root = new URL("../../node_modules/pdfjs-dist/", import.meta.url).pathname;
const pdf = await getDocument({ data: new Uint8Array(readFileSync(from)), cMapUrl: `${root}cmaps/`, cMapPacked: true, standardFontDataUrl: `${root}standard_fonts/`, verbosity: 0 }).promise;
const read = [];
for (let n = 1; n <= pdf.numPages; n++) {
  const page = await pdf.getPage(n);
  const { items } = await page.getTextContent();
  const { fnArray, argsArray } = await page.getOperatorList();
  const drawn = argsArray.flatMap((args, i) => (fnArray[i] === OPS.showText ? args[0].map((g) => g?.unicode ?? "") : [])).join("");
  read.push({ items: items.filter((item) => item.str !== undefined), drawn });
}
const kept = mode === "printed" ? printedOnly(read.map((page) => page.items)) : read.map((page) => page.items);
const pages = kept.map((items, i) => pageLines(markCuts(items, read[i].drawn)));
const text = joinPages(pages, []);
writeFileSync(to, text);
console.log(`${pages.length}쪽, ${text.split("\n").length}줄, 글자 없는 쪽 ${emptyPages(pages, 1).length}, 깨짐 ${isUnreadable(text)}`);
