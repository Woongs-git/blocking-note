import { useEffect, useMemo, useState } from "react";
import Modal from "../common/Modal.jsx";
import PdfPicker from "./PdfPicker.jsx";
import { NOTE_KINDS, noteKind } from "../model/flow/notes.js";
import { addPdfText } from "../model/script/pdfText.js";
import { ownerFor, pageNumbers, parseScript } from "../model/script/script.js";

const SAMPLE = "민수: 어디 가?\n지영: 집에.\n(지영, 문 쪽으로 간다)";

// 대본 붙여넣기 창. 왼쪽 글을 고치면 오른쪽의 나눈 결과가 바로 바뀐다
// draft: 적다 만 글을 두는 곳(ref). 창을 그냥 닫아도 다시 열면 이어서 고칠 수 있다
export default function ScriptDialog({ draft, show, hasItems, onSubmit, onClose }) {
  const [text, setText] = useState(draft.current?.text ?? "");
  const [fromPdf, setFromPdf] = useState(draft.current?.fromPdf ?? ""); // PDF에서 마지막으로 가져온 글
  const [chosen, setChosen] = useState(draft.current?.chosen ?? {}); // 직접 고른 이름만 담는다. 나머지는 짐작한 대로
  useEffect(() => { draft.current = { text, fromPdf, chosen }; }, [text, fromPdf, chosen]);

  const known = [...show.groups, ...show.people].map((o) => o.name);
  const rows = useMemo(() => parseScript(text, known), [text]);
  const skipped = useMemo(() => pageNumbers(text), [text]);
  const names = [...new Set(rows.flatMap((r) => r.names))];
  const owners = Object.fromEntries(names.map((name) => [name, ownerFor(show, name, chosen[name])]));
  const everyone = [...known, ...names.filter((name) => owners[name] === "new")];
  const isNote = (row) => row.names.every((name) => owners[name] === "note");

  // 다른 이름은 여러 번 나오는데 한 번만 나왔으면, 배역이 아니라 "이렇게 말했어:" 같은 글일 수 있다
  const timesOf = (name) => rows.filter((r) => r.names.includes(name)).length;
  const someRepeat = names.some((name) => timesOf(name) > 1);
  const isDoubtful = (name) => someRepeat && owners[name] === "new" && timesOf(name) === 1;

  // PDF를 읽는 동안 고쳤을 수도 있어서, 끝난 때의 글(current)에 잇는다
  function takePdfText(added) {
    setText((current) => addPdfText(current, fromPdf, added));
    setFromPdf(added);
  }

  function submit(e) {
    e.preventDefault();
    if (rows.length === 0) return;
    onSubmit(rows, owners);
    onClose();
  }

  return (
    <Modal title="대본 넣기" className="script-dialog" onClose={onClose}>
      <form onSubmit={submit}>
        <p>
          PDF 파일을 선택하거나, 글자를 복사해 아래 왼쪽 칸에 붙여넣기. 장면 하나씩 권장
          {hasItems && <><br /><b>현재 장의 맨 뒤에 추가됨.</b> 같은 장면을 다시 넣으면 대사가 중복됨</>}
        </p>
        <PdfPicker names={known} onText={takePdfText} />
        <div className="columns">
          <textarea aria-label="대본 글" placeholder={SAMPLE} autoFocus value={text} onChange={(e) => setText(e.target.value)} />
          <div className="result">
            {rows.length === 0 && <p>붙여넣으면 이름과 대사로 나뉨</p>}
            {names.map((name) => (
              <label key={name}>
                <b>{name}</b>
                <select value={owners[name]} onChange={(e) => setChosen({ ...chosen, [name]: e.target.value })}>
                  <option value="new">새 배역으로 넣기</option>
                  {show.groups.map((g) => <option key={g.id} value={g.id}>{g.name} (그룹)</option>)}
                  {show.people.filter((p) => !p.mark || p.id === owners[name]).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  <option value="note">이름 아님 (지문)</option>
                </select>
                {isDoubtful(name) && <small>한 번만 나옴. 배역 이름인지 확인 필요</small>}
              </label>
            ))}
            <ol>
              {rows.map((row, i) => (
                <li key={i} className={isNote(row) ? "note" : ""}>{row.names.length > 0 && <b>{row.names.join(", ")}</b>} {isNote(row) && noteKind(row.text, everyone) === "cue" && <small className="cue">{NOTE_KINDS.cue}</small>} {row.text}</li>
              ))}
            </ol>
          </div>
        </div>
        {skipped.length > 0 && <p>숫자만 있는 {skipped.length}줄은 쪽 번호로 보고 제외함: {skipped.slice(0, 8).join(" / ")}{skipped.length > 8 && " …"}. 대사라면 앞에 이름 추가</p>}
        <p>잘못 나뉜 줄은 왼쪽 글에서 <b>이름: 대사</b> 형식으로 수정</p>
        <div className="answers">
          <button type="button" onClick={onClose}>닫기</button>
          <button className="main" disabled={rows.length === 0}>{rows.length > 0 ? `${rows.length}줄 넣기` : "넣기"}</button>
        </div>
      </form>
    </Modal>
  );
}
