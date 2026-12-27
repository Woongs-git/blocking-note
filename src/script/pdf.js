// PDF를 읽는 도구(pdf.js)를 쓰는 곳. 파일은 이 브라우저 안에서만 읽고 어디에도 보내지 않는다
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { isUnreadable, joinPages, pageLines } from "../model/pdfText.js";

// 한글 글자표. 글자표가 파일에 없는 PDF를 읽을 때 쓴다. 완성본(build)에서는 vite.config.js가 cmaps로 옮겨 둔다
const cMapPath = import.meta.env.DEV ? "/node_modules/pdfjs-dist/cmaps/" : `${import.meta.env.BASE_URL}cmaps/`;

const MESSAGES = {
  PasswordException: "비밀번호가 걸린 PDF예요. 비밀번호를 푼 파일을 골라 주세요",
  InvalidPDFException: "PDF가 아니거나 망가진 파일이에요",
};
export const pdfProblem = (error) => MESSAGES[error?.name] ?? "PDF를 읽지 못했어요. 다른 파일로 해 보거나, 글자를 복사해서 붙여넣어 주세요";

// 다 쓰면 pdf.loadingTask.destroy()로 닫는다
export async function openPdf(file) {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist"); // 큰 도구라서 PDF를 고를 때만 불러온다
  GlobalWorkerOptions.workerSrc = workerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  return getDocument({ data, cMapUrl: new URL(cMapPath, location.href).href, cMapPacked: true }).promise;
}

// from쪽부터 to쪽까지의 글. problem: null | "empty"(글자가 없는 스캔본) | "unreadable"(글자가 깨짐)
export async function readPdfText(pdf, from, to, names) {
  const pages = [];
  for (let n = from; n <= to; n++) {
    const page = await pdf.getPage(n);
    const { items } = await page.getTextContent();
    pages.push(pageLines(items.filter((item) => item.str !== undefined)));
  }
  const text = joinPages(pages, names);
  if (!pages.flat().some((line) => line)) return { text: "", problem: "empty" };
  return { text, problem: isUnreadable(text) ? "unreadable" : null };
}
