// PDF를 읽는 도구(pdf.js)를 쓰는 곳. 파일은 이 브라우저 안에서만 읽고 어디에도 보내지 않는다
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { emptyPages, isUnreadable, joinPages, markCuts, pageLines, seenText } from "../model/script/pdfText.js";

// 한글 글자표. 글자표가 파일에 없는 PDF를 읽을 때 쓴다. 완성본(build)에서는 vite.config.js가 cmaps로 옮겨 둔다
const cMapPath = import.meta.env.DEV ? "/node_modules/pdfjs-dist/cmaps/" : `${import.meta.env.BASE_URL}cmaps/`;

const MESSAGES = {
  PasswordException: "비밀번호가 걸린 PDF. 비밀번호를 해제한 파일 선택",
  InvalidPDFException: "PDF가 아니거나 손상된 파일",
};
export const pdfProblem = (error) => MESSAGES[error?.name] ?? "PDF 읽기 실패. 다른 파일을 선택하거나 글자를 복사해 붙여넣기";

// 다 쓰면 pdf.loadingTask.destroy()로 닫는다
export async function openPdf(file) {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist"); // 큰 도구라서 PDF를 고를 때만 불러온다
  GlobalWorkerOptions.workerSrc = workerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  return getDocument({ data, cMapUrl: new URL(cMapPath, location.href).href, cMapPacked: true }).promise;
}

// from쪽부터 to쪽까지의 글. empty: 글자가 없는 쪽들. problem: null | "empty"(글자가 없는 스캔본) | "unreadable"(글자가 깨짐)
export async function readPdfText(pdf, from, to, names) {
  const { OPS } = await import("pdfjs-dist");
  const pages = [];
  for (let n = from; n <= to; n++) {
    const page = await pdf.getPage(n);
    const { items } = await page.getTextContent();
    const { pieces, drawn } = seenText(items, await page.getOperatorList(), OPS);
    pages.push(pageLines(markCuts(pieces, drawn)));
  }
  const text = joinPages(pages, names);
  const empty = emptyPages(pages, from);
  if (empty.length === pages.length) return { text: "", problem: "empty" };
  return { text, empty, problem: isUnreadable(text) ? "unreadable" : null };
}
