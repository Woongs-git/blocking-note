import { useState } from "react";

const isEnter = (e) => e.key === "Enter" && !e.nativeEvent.isComposing; // 한글 조합 중인 Enter는 넘어간다

// 색 점이 붙은 이름 버튼. 대사 칸의 말하는 사람 버튼도 이것을 쓴다.
export function PersonButton({ person, pressed, onClick }) {
  return (
    <button className="person" aria-pressed={pressed} style={{ "--color": person.color }} onClick={onClick}>
      {person.name}
    </button>
  );
}

export default function Toolbar({
  people, focus, picked, onPick, onAdd, onRename, onRemove,
  setPieces, onAddPiece, onRenamePiece, onRemovePiece,
  playing, hasPrevious, hasNext, hasCues, onStep, onPlay, onStop, canUndo, onUndo,
}) {
  const [showPieces, setShowPieces] = useState(false); // 대도구 목록을 펼쳤는지

  return (
    <>
      <div className="toolbar">
        <div className="people" role="group" aria-label="고른 사람" inert={playing}>
          {people.map((p) => (
            <PersonButton key={p.id} person={p} pressed={picked.includes(p.id)} onClick={(e) => onPick(p.id, e.shiftKey)} />
          ))}
          <AddByName label="+ 사람" inputLabel="새 사람 이름" onAdd={onAdd} />
          <AddByName label="+ 대도구" inputLabel="새 대도구 이름" onAdd={onAddPiece} />
          {setPieces.length > 0 && (
            <button aria-expanded={showPieces} onClick={() => setShowPieces(!showPieces)}>
              대도구 {setPieces.length}개 {showPieces ? "▴" : "▾"}
            </button>
          )}
        </div>
        <div className="controls">
          <button disabled={!canUndo || playing} onClick={onUndo} title="⌘Z">되돌리기</button>
          <button disabled={!hasPrevious || playing} onClick={() => onStep(-1)}>이전</button>
          {playing ? (
            <button className="play" onClick={onStop}>■ 정지</button>
          ) : (
            <button className="play" disabled={!hasCues} onClick={onPlay}>▶ 재생</button>
          )}
          <button disabled={!hasNext || playing} onClick={() => onStep(1)}>다음</button>
        </div>
      </div>
      <div inert={playing}>
        {picked.length === 1 ? (
          <PersonEditor key={focus.id} person={focus} isLast={people.length === 1} onRename={onRename} onRemove={onRemove} />
        ) : (
          <div className="editor">{picked.length}명을 골랐어요. Shift+클릭으로 더하거나 뺄 수 있어요.</div>
        )}
        {showPieces && setPieces.length > 0 && (
          <div className="editor pieces">
            {setPieces.map((piece) => (
              <span key={piece.id}>
                <NameField label={`${piece.name} 이름`} name={piece.name} onRename={(name) => onRenamePiece(piece, name)} />
                <button onClick={() => onRemovePiece(piece)}>지우기</button>
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// 누르면 이름 칸이 열리는 추가 버튼
function AddByName({ label, inputLabel, onAdd }) {
  const [name, setName] = useState(null); // null이면 이름 칸을 닫아 둔다
  if (name === null) return <button onClick={() => setName("")}>{label}</button>;

  function add() {
    if (name.trim()) onAdd(name);
    setName(null);
  }

  return (
    <>
      <input
        autoFocus
        aria-label={inputLabel}
        placeholder="이름"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (isEnter(e)) add();
          if (e.key === "Escape") setName(null);
        }}
      />
      <button onClick={add}>추가</button>
    </>
  );
}

// 고른 사람의 이름을 바꾸거나 지운다
function PersonEditor({ person, isLast, onRename, onRemove }) {
  const [asking, setAsking] = useState(false);

  if (asking && !isLast) {
    return (
      <div className="editor">
        {person.name}의 동선도 모두 지울까요?
        <button onClick={() => onRemove(person)}>지우기</button>
        <button onClick={() => setAsking(false)}>취소</button>
      </div>
    );
  }

  return (
    <div className="editor">
      <label htmlFor="person-name">이름</label>
      <NameField id="person-name" name={person.name} onRename={(name) => onRename(person, name)} />
      <button disabled={isLast} title={isLast ? "마지막 한 명은 지울 수 없어요" : undefined} onClick={() => setAsking(true)}>
        지우기
      </button>
    </div>
  );
}

// Enter를 누르거나 칸을 벗어날 때 이름이 바뀐다. 비우면 원래 이름으로 돌아온다.
function NameField({ id, label, name, onRename }) {
  function save(e) {
    const next = e.target.value.trim();
    if (next && next !== name) onRename(next);
    else e.target.value = name;
  }

  return (
    <input
      id={id}
      key={name}
      aria-label={label}
      defaultValue={name}
      autoComplete="off"
      onBlur={save}
      onKeyDown={(e) => isEnter(e) && e.target.blur()}
    />
  );
}
