import { useEffect, useMemo, useState } from "react";
import Modal from "../common/Modal.jsx";
import PdfPicker from "./PdfPicker.jsx";
import { useReview } from "./useReview.js";
import { NOTE_KINDS, noteKind } from "../model/flow/notes.js";
import { dropPdfText, takePdfText } from "../model/script/pdfText.js";
import { adviceFor, linesFor, piecesOf, speakerAt } from "../model/script/review.js";
import { mainName, ownerFor, ownersFor, pageNumbers, parseScript } from "../model/script/script.js";

const SAMPLE = "민수: 어디 가?\n지영: 집에.\n(지영, 문 쪽으로 간다)";
// 대본 붙여넣기 창. 왼쪽 글을 고치면 오른쪽의 나눈 결과가 바로 바뀐다
// draft: 적다 만 글을 두는 곳(ref). 창을 그냥 닫아도 다시 열면 이어서 고칠 수 있다
export default function ScriptDialog({ draft, show, hasItems, onSubmit, onClose }) {
  const [text, setText] = useState(draft.current?.text ?? "");
  const [imports, setImports] = useState(draft.current?.imports ?? []); // PDF에서 가져온 기록
  const [dropped, setDropped] = useState(null); // 가져온 글을 삭제하기 전의 { text, imports }. 다시 넣을 수 있게
  const [chosen, setChosen] = useState(draft.current?.chosen ?? {}); // 직접 고른 이름만 담는다. 나머지는 짐작한 대로
  const [changes, setChanges] = useState(draft.current?.changes ?? {}); // AI가 권한 대로 바꾼 줄 { 줄의 key: { kind, names } }
  const [editing, setEditing] = useState([]); // 줄마다 직접 고치는 중인 줄들의 번호
  useEffect(() => setEditing([]), [text]); // 글을 고치면 번호가 달라진다
  useEffect(() => { draft.current = { text, imports, chosen, changes }; }, [text, imports, chosen, changes]);

  const known = [...show.groups, ...show.people].map((o) => o.name);
  const parsed = useMemo(() => parseScript(text, known), [text]);
  const lines = useMemo(() => {
    try {
      return linesFor(text, known);
    } catch {
      return []; // 원문의 줄을 찾지 못했다. AI도 읽지 못해서 권하는 것이 없다
    }
  }, [text]);
  const pieces = piecesOf(parsed, lines, changes);
  const skipped = useMemo(() => pageNumbers(text), [text]);
  const names = [...new Set(pieces.flatMap((r) => r.names))];
  const timesOf = (name) => pieces.filter((r) => r.names.includes(name)).length;
  const owners = ownersFor(show, Object.fromEntries(names.map((name) => [name, timesOf(name)])), chosen);
  const main = (name) => mainName(name, owners); // "민수"를 "김민수"로
  const isAlias = (name) => main(name) !== name;
  const rows = pieces.map((row) => ({ ...row, names: [...new Set(row.names.map(main))] }));
  const everyone = [...known, ...names.filter((name) => owners[name] === "new" || isAlias(name))];
  const isNote = (row) => row.names.every((name) => owners[name] === "note");

  // AI는 권하기만 하고, 바꾸는 것은 사용자가 버튼으로 한다
  const kinds = rows.map((row) => (isNote(row) ? row.kind ?? noteKind(row.text, everyone) : "speech"));
  const review = useReview(text, known);
  const advice = rows.map((row, i) => (review.state === "done" ? adviceFor(row, lines, review.chances, kinds[i]) : []));
  const doubted = advice.flat().reduce((sum, { at }) => sum + at.length, 0);
  const isPerson = (name) => (owners[main(name)] ?? ownerFor(show, name)) !== "note";
  const speakers = [...new Set([...names, ...known])].filter(isPerson);
  const reviewed = {
    reading: "AI가 다시 읽는 중…",
    done: doubted > 0 ? `AI가 ${doubted}줄을 의심함. ⚠를 누르면 바뀜` : "AI가 의심한 줄 없음",
    failed: "AI가 다시 읽지 못함. 그대로 넣어도 됨",
  }[review.state];

  // 줄들(at)을 한꺼번에 바꾼다. 같은 것(change)을 나눠 가진 줄끼리 한 덩어리가 된다
  const change = (at, to) => setChanges((now) => ({ ...now, ...Object.fromEntries(at.map((i) => [lines[i].key, to])) }));
  const undo = (at) => setChanges((now) => Object.fromEntries(Object.entries(now).filter(([key]) => !at.some((i) => lines[i].key === key))));

  // AI가 권하는 것 하나를 어떻게 바꿀지. 대사인데 아는 사람이 한 명도 없으면 null. now: 지금까지 바꾼 것
  function wayOf({ kind, at }, now = changes) {
    if (kind !== "speech") return { kind, names: [] };
    const before = speakerAt(at[0], lines, parsed, now, speakers, isPerson);
    const who = [...new Set((before.length > 0 ? before : speakers.slice(0, 1)).map(main))];
    return who.length > 0 ? { kind, names: who } : null;
  }

  // 위에서부터 차례로 바꾼다. 앞에서 바꾼 줄의 사람이 다음 줄의 짐작에 쓰인다
  const changeAll = () => setChanges(advice.flat().sort((a, b) => a.at[0] - b.at[0]).reduce((now, one) => {
    const to = wayOf(one, now);
    return to ? { ...now, ...Object.fromEntries(one.at.map((i) => [lines[i].key, to])) } : now;
  }, changes));

  // 덩어리 하나를 줄마다 보여 주고, 누구의 대사인지나 지문인지 고르게 한다. 고르면 바로 바뀐다
  const editor = (
    <li key="editor" className="line-editor">
      {editing.map((i) => {
        const line = lines[i];
        const at = rows.findIndex((row) => row.at.includes(i));
        const now = changes[line.key]?.kind === "join" ? "join" : kinds[at] === "speech" ? `speech:${rows[at].names.join(", ")}` : kinds[at];
        const choose = (value) => {
          const [kind, who] = value.split(/:(.*)/s);
          change([i], kind === "join" ? { kind } : { kind, names: who ? who.split(", ") : [] });
        };
        return (
          <label key={i}>
            <select aria-label={`“${line.text.slice(0, 20)}”의 종류`} value={now} onChange={(e) => choose(e.target.value)}>
              {i > 0 && <option value="join">↑ 윗줄에 잇기</option>}
              {[...new Set([...(kinds[at] === "speech" ? [rows[at].names.join(", ")] : []), ...speakers.filter((name) => !isAlias(name))])].map((name) => <option key={name} value={`speech:${name}`}>{name}의 대사</option>)}
              {Object.entries(NOTE_KINDS).map(([kind, name]) => <option key={kind} value={kind}>{name}</option>)}
            </select>
            <span>{line.text}</span>
          </label>
        );
      })}
      <button type="button" className="doubt" onClick={() => setEditing([])}>다 고침</button>
    </li>
  );
  const isEditing = (row) => row.at.length > 0 && row.at.every((i) => editing.includes(i));
  const editorAt = editing.length > 0 ? rows.findIndex((row) => row.at[0] >= editing[0]) : -1; // 첫 줄을 윗줄에 이었으면 그 아래에 둔다

  // AI가 권하는 것 하나의 버튼. 덩어리의 일부만 바뀌면 어느 줄인지 첫머리를 보여 준다
  function adviceButton(row, { kind, at }) {
    const to = wayOf({ kind, at });
    if (!to) return <small key={kind}>⚠ 대사일 수도</small>;
    const first = lines[at[0]].text;
    const where = at.length === row.at.length ? "" : ` (“${first.slice(0, 12)}${first.length > 12 ? "…" : ""}”${at.length > 1 ? ` 외 ${at.length - 1}줄` : ""})`;
    return (
      <button key={kind} type="button" className="doubt" onClick={() => change(at, to)}>
        ⚠ {kind === "speech" ? `${to.names.join(", ")}의 대사로` : `${NOTE_KINDS[kind]}으로`} 바꾸기{where}
      </button>
    );
  }

  // 다른 이름은 여러 번 나오는데 한 번만 나왔으면, 배역이 아니라 "이렇게 말했어:" 같은 글일 수 있다
  const someRepeat = names.some((name) => timesOf(name) > 1);
  const isDoubtful = (name) => someRepeat && owners[name] === "new" && timesOf(name) === 1;

  function put(next, old = null) {
    setText(next.text);
    setImports(next.imports);
    setDropped(old);
  }

  function submit(e) {
    e.preventDefault();
    if (rows.length === 0) return;
    onSubmit(rows.map((row, i) => (kinds[i] === "speech" ? row : { ...row, kind: kinds[i] })), owners); // 지문과 음향·조명은 화면에 보인 대로 넣는다
    onClose();
  }

  return (
    <Modal title="대본 넣기" className="script-dialog" onClose={onClose}>
      <form onSubmit={submit}>
        <p>
          PDF 파일을 선택하거나, 글자를 복사해 아래 왼쪽 칸에 붙여넣기. 장면 하나씩 권장
          {hasItems && <><br /><b>현재 장의 맨 뒤에 추가됨.</b> 같은 장면을 다시 넣으면 대사가 중복됨</>}
        </p>
        <PdfPicker
          names={known}
          onText={(added) => put(takePdfText(draft.current, added))} // draft: PDF를 읽는 동안 고쳤을 수도 있어서, 끝난 때의 글에 잇는다
          onDrop={imports.length > 0 && text.trim() ? () => put(dropPdfText({ text, imports }), { text, imports }) : null}
          onPutBack={dropped && (() => put(dropped))}
        />
        <div className="columns">
          <textarea aria-label="대본 글" placeholder={SAMPLE} autoFocus value={text} onChange={(e) => { setText(e.target.value); setDropped(null); }} />
          <div className="result">
            {rows.length === 0 && <p>붙여넣으면 이름과 대사로 나뉨</p>}
            {names.length > 0 && (
              <details className="cast" open>
                <summary>등장인물 {names.filter((name) => !isAlias(name)).length}명</summary>
                <div>
                {names.map((name) => (
                  <label key={name}>
                    <b>{name}</b>
                    <select value={owners[name]} onChange={(e) => setChosen({ ...chosen, [name]: e.target.value })}>
                      <option value="new">새 배역으로 넣기</option>
                      {names.filter((other) => other !== name && isPerson(other) && (!isAlias(other) || owners[name] === `as:${other}`)).map((other) => <option key={other} value={`as:${other}`}>{other} (같은 사람)</option>)}
                      {show.groups.map((g) => <option key={g.id} value={g.id}>{g.name} (그룹)</option>)}
                      {show.people.filter((p) => !p.mark || p.id === owners[name]).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      <option value="note">이름 아님 (지문)</option>
                    </select>
                    {isDoubtful(name) && <small>한 번만 나옴. 배역 이름인지 확인 필요</small>}
                  </label>
                ))}
                </div>
              </details>
            )}
            {rows.length > 0 && reviewed && <p role="status">{reviewed}</p>}
            {(doubted > 0 || rows.some((row) => row.isChanged)) && (
              <div className="for-all">
                {doubted > 0 && <button type="button" className="doubt" onClick={changeAll}>⚠ 모두 바꾸기</button>}
                {rows.some((row) => row.isChanged) && <button type="button" className="doubt" onClick={() => setChanges({})}>모두 되돌리기</button>}
              </div>
            )}
            <ol>
              {rows.map((row, i) => [i === editorAt && editor, !isEditing(row) && (
                <li key={i} className={isNote(row) ? "note" : ""}>
                  {row.isChanged && row.names.length > 0 ? (
                    <select aria-label="누구의 대사" value={row.names.join(", ")} onChange={(e) => change(row.at, { kind: "speech", names: e.target.value.split(", ") })}>
                      {[...new Set([row.names.join(", "), ...speakers.filter((name) => !isAlias(name))])].map((name) => <option key={name}>{name}</option>)}
                    </select>
                  ) : row.names.length > 0 && <b>{row.names.join(", ")}</b>}{" "}
                  {kinds[i] === "cue" && <small className="cue">{NOTE_KINDS.cue}</small>} {row.text}{" "}
                  {advice[i].map((one) => adviceButton(row, one))}
                  {row.isChanged && <button type="button" className="doubt" onClick={() => undo(row.at)}>되돌리기</button>}
                  {row.at.length > 0 && <button type="button" className="doubt fix" onClick={() => setEditing(row.at)}>직접 고치기</button>}
                </li>
              )])}
              {editing.length > 0 && editorAt === -1 && editor}
            </ol>
          </div>
        </div>
        {skipped.length > 0 && <p>숫자만 있는 {skipped.length}줄은 쪽 번호로 보고 제외함: {skipped.slice(0, 8).join(" / ")}{skipped.length > 8 && " …"}. 대사라면 앞에 이름 추가</p>}
        <p>잘못 나뉜 줄은 오른쪽에서 <b>직접 고치기</b>. 한 줄을 둘로 나누려면 왼쪽 글에서 Enter</p>
        <div className="answers">
          <button type="button" onClick={onClose}>닫기</button>
          <button className="main" disabled={rows.length === 0}>{rows.length > 0 ? `${rows.length}줄 넣기` : "넣기"}</button>
        </div>
      </form>
    </Modal>
  );
}
