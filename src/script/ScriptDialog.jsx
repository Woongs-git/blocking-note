import { useEffect, useMemo, useState } from "react";
import IconButton from "../common/IconButton.jsx";
import Modal from "../common/Modal.jsx";
import NameInput from "./NameInput.jsx";
import PdfPicker from "./PdfPicker.jsx";
import TogetherSelect from "./TogetherSelect.jsx";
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
  const [added, setAdded] = useState(draft.current?.added ?? []); // 앱이 못 찾아서 직접 추가한 등장인물의 이름
  const [editing, setEditing] = useState([]); // 줄마다 직접 고치는 중인 줄들의 번호
  const [naming, setNaming] = useState(null); // 직접 고치다가 새 등장인물의 이름을 적는 중인 줄의 번호
  useEffect(() => { setEditing([]); setNaming(null); }, [text]); // 글을 고치면 번호가 달라진다
  useEffect(() => { draft.current = { text, imports, chosen, changes, added }; }, [text, imports, chosen, changes, added]);

  const known = [...new Set([...[...show.groups, ...show.people].map((o) => o.name), ...added])];
  const parsed = useMemo(() => parseScript(text, known, added), [text, added]);
  const lines = useMemo(() => {
    try {
      return linesFor(text, known, added);
    } catch {
      return []; // 원문의 줄을 찾지 못했다. AI도 읽지 못해서 권하는 것이 없다
    }
  }, [text, added]);
  const pieces = piecesOf(parsed, lines, changes);
  const skipped = useMemo(() => pageNumbers(text), [text]);
  const names = [...new Set([...pieces.flatMap((r) => r.names), ...added])];
  const timesOf = (name) => pieces.filter((r) => r.names.includes(name)).length;
  const owners = ownersFor(show, Object.fromEntries(names.map((name) => [name, timesOf(name)])), chosen);
  const main = (name) => mainName(name, owners); // "민수"를 "김민수"로
  const isAlias = (name) => main(name) !== name;
  const rows = pieces.map((row) => ({ ...row, names: [...new Set(row.names.map(main))] }));
  const everyone = [...known, ...names.filter((name) => owners[name] === "new" || isAlias(name))];
  const isNote = (row) => row.names.every((name) => owners[name] === "note");

  // AI는 권하기만 하고, 바꾸는 것은 사용자가 버튼으로 한다
  const kinds = rows.map((row) => (isNote(row) ? row.kind ?? noteKind(row.text, everyone) : "speech"));
  const review = useReview(text, known, added);
  const advice = rows.map((row, i) => (review.state === "done" ? adviceFor(row, lines, review.chances, kinds[i]) : []));
  const doubted = advice.flat().reduce((sum, { at }) => sum + at.length, 0);
  const isPerson = (name) => (owners[main(name)] ?? ownerFor(show, name)) !== "note";
  const speakers = [...new Set([...names, ...known])].filter(isPerson);
  const reviewed = {
    reading: "AI가 다시 읽는 중…",
    done: doubted > 0 ? `AI가 ${doubted}줄을 의심함` : "AI가 의심한 줄 없음",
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

  const singles = speakers.filter((name) => !isAlias(name)); // 고를 수 있는 사람들. 같은 사람의 다른 이름은 뺀다
  const rowOf = (i) => rows.findIndex((row) => row.at.includes(i));
  const spoken = editing.filter((i) => kinds[rowOf(i)] === "speech" && changes[lines[i].key]?.kind !== "join"); // 고치는 줄 가운데 대사
  const inAll = (spoken.length > 0 ? rows[rowOf(spoken[0])].names : []).filter((name) => spoken.every((i) => rows[rowOf(i)].names.includes(name))); // 그 모두에 있는 사람

  // 고치는 대사 모두에 사람을 한꺼번에 넣거나 뺀다. 줄마다 따로 있던 사람은 그대로 둔다
  const changeSpoken = (names) => setChanges((now) => ({ ...now, ...Object.fromEntries(spoken.map((i) => {
    const own = rows[rowOf(i)].names.filter((name) => !inAll.includes(name) && !names.includes(name));
    return [lines[i].key, { kind: "speech", names: [...names, ...own] }];
  })) }));

  // 덩어리 하나를 줄마다 보여 주고, 누구의 대사인지나 지문인지 고르게 한다. 고르면 바로 바뀐다
  const editor = (
    <li key="editor" className="line-editor">
      {editing.map((i) => {
        const line = lines[i];
        const at = rowOf(i);
        const now = changes[line.key]?.kind === "join" ? "join" : kinds[at] === "speech" ? `speech:${rows[at].names.join(", ")}` : kinds[at];
        const choose = (value) => {
          if (value === "add") return setNaming(i);
          const [kind, who] = value.split(/:(.*)/s);
          change([i], kind === "join" ? { kind } : { kind, names: who ? who.split(", ") : [] });
        };
        if (naming === i) return (
          <div key={i} className="naming">
            <NameInput autoFocus onAdd={(name) => { addName(name); change([i], { kind: "speech", names: [name] }); setNaming(null); }} onClose={() => setNaming(null)} />
            <span>{line.text}</span>
          </div>
        );
        return (
          <div key={i} className="one">
            <select aria-label={`“${line.text.slice(0, 20)}”의 종류`} value={now} onChange={(e) => choose(e.target.value)}>
              {i > 0 && <option value="join">↑ 윗줄에 잇기</option>}
              {[...new Set([...(kinds[at] === "speech" ? [rows[at].names.join(", ")] : []), ...singles])].map((name) => <option key={name} value={`speech:${name}`}>{name}의 대사</option>)}
              {Object.entries(NOTE_KINDS).map(([kind, name]) => <option key={kind} value={kind}>{name}</option>)}
              <option value="add">+ 등장인물 추가…</option>
            </select>
            {spoken.includes(i) && <TogetherSelect label={`“${line.text.slice(0, 20)}”을 함께 하는 사람`} title="+ 함께" names={rows[at].names} speakers={singles} onChange={(names) => change([i], { kind: "speech", names })} />}
            <span>{line.text}</span>
          </div>
        );
      })}
      <button type="button" className="doubt" onClick={() => setEditing([])}>다 고침</button>
      {spoken.length > 1 && <TogetherSelect label="모든 줄을 함께 하는 사람" title="+ 모든 줄에 함께" names={inAll} speakers={singles} onChange={changeSpoken} />}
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
      <button key={kind} type="button" className="doubt main" onClick={() => change(at, to)}>
        ⚠ {kind === "speech" ? `${to.names.join(", ")}의 대사로` : `${NOTE_KINDS[kind]}으로`} 바꾸기{where}
      </button>
    );
  }

  // 이미 있는 배역이나 그룹이면 그 색. 새 배역의 색은 넣을 때 정해진다
  const colorOf = (name) => ({ "--color": [...show.groups, ...show.people].find((o) => o.id === owners[main(name)] || o.name === main(name))?.color });

  // 다른 이름은 여러 번 나오는데 한 번만 나왔으면, 배역이 아니라 "이렇게 말했어:" 같은 글일 수 있다
  const someRepeat = names.some((name) => timesOf(name) > 1);
  const isDoubtful = (name) => someRepeat && owners[name] === "new" && timesOf(name) === 1 && !added.includes(name);

  // 새로 그 사람의 대사가 된 줄은, 전에 바꿔 둔 것(앞사람의 대사로 바꾸기 등)을 풀어야 그 사람에게 간다
  function addName(name) {
    const next = [...new Set([...added, name])];
    setAdded(next);
    try {
      const names = [...new Set([...known, name])];
      const read = parseScript(text, names, next);
      const gone = linesFor(text, names, next).filter((line) => read[line.row]?.names.includes(name)).map((line) => line.key);
      setChanges((now) => Object.fromEntries(Object.entries(now).filter(([key]) => !gone.includes(key))));
    } catch {
      // 줄을 맞추지 못하면 바꿔 둔 것을 그대로 둔다
    }
  }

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
        <PdfPicker
          names={known}
          onText={(added) => put(takePdfText(draft.current, added))} // draft: PDF를 읽는 동안 고쳤을 수도 있어서, 끝난 때의 글에 잇는다
          onDrop={imports.length > 0 && text.trim() ? () => put(dropPdfText({ text, imports }), { text, imports }) : null}
          onPutBack={dropped && (() => put(dropped))}
        />
        <div className="for-all">
          {rows.length > 0 && reviewed && <p role="status">{reviewed}</p>}
          {rows.some((row) => row.isChanged) && <button type="button" onClick={() => setChanges({})}>모두 되돌리기</button>}
          {doubted > 0 && <button type="button" className="main" onClick={changeAll}>⚠ 모두 바꾸기</button>}
        </div>
        <div className="columns">
          <textarea aria-label="대본 글" placeholder={SAMPLE} autoFocus value={text} onChange={(e) => { setText(e.target.value); setDropped(null); }} />
          <div className="result">
            {rows.length === 0 && <p>PDF 파일을 고르거나, 글자를 복사해 왼쪽 칸에 붙여넣기. 이름과 대사로 저절로 나뉨. 장면 하나씩 권장</p>}
            {rows.length > 0 && (
              <details className="cast" open>
                <summary>등장인물 {names.filter((name) => !isAlias(name)).length}명</summary>
                <div>
                {names.map((name) => (
                  <span key={name} className="person">
                    <b className="tinted" style={colorOf(name)}><i />{name}</b>
                    {added.includes(name) && <IconButton shape="close" name={`${name} 추가 취소`} type="button" className="drop-name" onClick={() => setAdded(added.filter((one) => one !== name))} />}
                    <select aria-label={`${name}: 누구인지`} value={owners[name]} onChange={(e) => setChosen({ ...chosen, [name]: e.target.value })}>
                      <option value="new">새 배역으로 넣기</option>
                      {names.filter((other) => other !== name && isPerson(other) && (!isAlias(other) || owners[name] === `as:${other}`)).map((other) => <option key={other} value={`as:${other}`}>{other} (같은 사람)</option>)}
                      {show.groups.map((g) => <option key={g.id} value={g.id}>{g.name} (그룹)</option>)}
                      {show.people.filter((p) => !p.mark || p.id === owners[name]).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      <option value="note">이름 아님 (지문)</option>
                    </select>
                    {isDoubtful(name) && <small>한 번만 나옴. 배역 이름인지 확인 필요</small>}
                    {timesOf(name) === 0 && <small>대사 없음. 줄의 ‘직접 고치기’에서 고르기</small>}
                  </span>
                ))}
                <NameInput onAdd={addName} />
                </div>
              </details>
            )}
            <ol>
              {rows.map((row, i) => [i === editorAt && editor, !isEditing(row) && (
                <li key={i} className={`${isNote(row) ? "note" : ""} ${advice[i].length > 0 ? "doubted" : ""}`}>
                  {row.isChanged && row.names.length === 1 ? (
                    <select aria-label="누구의 대사" value={row.names[0]} onChange={(e) => change(row.at, { kind: "speech", names: [e.target.value] })}>
                      {[...new Set([row.names[0], ...singles])].map((name) => <option key={name}>{name}</option>)}
                    </select>
                  ) : (
                    <b>
                      {kinds[i] === "speech" ? row.names.map((name) => <span key={name} className="tinted" style={colorOf(name)}>{name}</span>) : <>{NOTE_KINDS[kinds[i]]}{row.names.length > 0 && <small>{row.names.join(", ")}</small>}</>}
                    </b>
                  )}
                  <span className="words">{row.text}</span>
                  <span className="ways">
                    {advice[i].map((one) => adviceButton(row, one))}
                    {row.isChanged && <button type="button" className="doubt" onClick={() => undo(row.at)}>되돌리기</button>}
                    {row.at.length > 0 && <button type="button" className="doubt fix" onClick={() => setEditing(row.at)}>직접 고치기</button>}
                  </span>
                </li>
              )])}
              {editing.length > 0 && editorAt === -1 && editor}
            </ol>
          </div>
        </div>
        <div className="foot">
          <div>
            {hasItems && <p><b>현재 장의 맨 뒤에 추가됨.</b> 같은 장면을 다시 넣으면 대사가 중복됨</p>}
            {skipped.length > 0 && <p>숫자만 있는 {skipped.length}줄은 쪽 번호로 보고 제외함: {skipped.slice(0, 8).join(" / ")}{skipped.length > 8 && " …"}. 대사라면 앞에 이름 추가</p>}
            {rows.length > 0 && <p>한 줄을 둘로 나누려면 왼쪽 글에서 Enter</p>}
          </div>
          <div className="answers">
            <button type="button" onClick={onClose}>닫기</button>
            <button className="main" disabled={rows.length === 0}>{rows.length > 0 ? `${rows.length}줄 넣기` : "넣기"}</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
