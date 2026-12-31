import { useEffect, useRef, useState } from "react";
import { clamp } from "../model/stage/stage.js";
import { openPdf, pdfProblem, readPdfText } from "./pdf.js";

const PROBLEMS = {
  empty: "글자가 없는 PDF(스캔본). 사진 속 글자를 복사해 아래 칸에 붙여넣기",
  unreadable: "글자가 깨지는 PDF. 사진 속 글자를 복사해 아래 칸에 붙여넣기",
};

// PDF를 고르고 몇 쪽을 가져올지 정하는 줄. names: 이미 있는 배역의 이름(머리글로 잘못 보고 빼지 않게)
// onDrop: 마지막으로 가져온 글 삭제, onPutBack: 삭제한 글 다시 넣기. 할 수 없을 때는 null
export default function PdfPicker({ names, onText, onDrop, onPutBack }) {
  const [file, setFile] = useState(null); // { name, pdf }
  const [range, setRange] = useState({ from: "1", to: "1" }); // 적는 중에는 비어 있을 수 있어서 글자로 둔다
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // 새 파일을 고르거나 창을 닫으면 쓰던 PDF를 닫는다
  useEffect(() => () => { file?.pdf.loadingTask.destroy(); }, [file]);

  // 늦게 끝난 일이 닫힌 창에 결과를 넣지 않게 한다
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  async function work(doing, fn) {
    setBusy(true);
    setMessage(doing);
    let result;
    try {
      result = await fn();
    } catch (error) {
      result = pdfProblem(error);
    }
    if (!open.current) return;
    setMessage(result);
    setBusy(false);
  }

  function choose(e) {
    const picked = e.target.files[0];
    e.target.value = ""; // 같은 파일을 다시 골라도 알아채게
    if (!picked) return;
    work("PDF 여는 중…", async () => {
      const pdf = await openPdf(picked);
      if (!open.current) return void pdf.loadingTask.destroy();
      setFile({ name: picked.name, pdf });
      setRange({ from: "1", to: String(Math.min(pdf.numPages, 3)) });
      return "가져올 쪽 지정 후 ‘글자 가져오기’";
    });
  }

  function read() {
    if (busy) return;
    const last = file.pdf.numPages;
    const from = clamp(Math.round(Number(range.from)) || 1, 1, last);
    const to = clamp(Math.round(Number(range.to)) || from, from, last);
    setRange({ from: String(from), to: String(to) });
    work("글자 가져오는 중…", async () => {
      const { text, problem, empty } = await readPdfText(file.pdf, from, to, names);
      if (problem) return PROBLEMS[problem];
      if (open.current) onText(text);
      const skipped = empty.length > 0 ? ` 글자가 없는 쪽: ${empty.slice(0, 5).join(", ")}${empty.length > 5 ? ` 외 ${empty.length - 5}쪽` : ""}.` : "";
      return `${from}~${to}쪽 가져옴.${skipped} 필요 없는 부분은 아래 칸에서 삭제`;
    });
  }

  const pageInput = (key, label) => (
    <input
      type="number" aria-label={label} min="1" max={file.pdf.numPages} value={range[key]}
      onChange={(e) => setRange({ ...range, [key]: e.target.value })}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); read(); } }} // Enter가 대본 넣기를 누르지 않게
    />
  );

  return (
    <div className="pdf-picker">
      <label className="file-button">
        {file ? "다른 PDF 고르기" : "PDF 파일 고르기"}
        <input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={choose} />
      </label>
      {file && (
        <>
          <span className="file-name" title={file.name}>{file.name}</span>
          <span className="pages">{pageInput("from", "시작 쪽")} ~ {pageInput("to", "끝 쪽")} / {file.pdf.numPages}쪽</span>
          <button type="button" disabled={busy} onClick={read}>글자 가져오기</button>
        </>
      )}
      <div className="pdf-state" hidden={!file && !message && !onDrop && !onPutBack}>
        <p role="status">{message}</p>
        {onDrop && <button type="button" disabled={busy} onClick={() => { onDrop(); setMessage("가져온 글 삭제함"); }}>방금 가져온 글 삭제</button>}
        {onPutBack && <button type="button" disabled={busy} onClick={() => { onPutBack(); setMessage("삭제한 글 다시 넣음"); }}>다시 넣기</button>}
      </div>
    </div>
  );
}
