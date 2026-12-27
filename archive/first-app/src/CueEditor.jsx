// 고른 줄 아래에 나오는 고치기 칸
export default function CueEditor({ cue, people, isFirst, isLast, onEdit, onMove, onRemove, onRedraw }) {
  return (
    <div className="cue-tools">
      {cue.line && (
        <div className="cue-line">
          <select
            aria-label="말하는 사람 바꾸기"
            value={cue.speakerId ?? ""}
            onChange={(e) => onEdit({ speakerId: e.target.value || null })}
          >
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="">없음</option>
          </select>
          <TextField label="대사 고치기" value={cue.line} onSave={(line) => onEdit({ line })} />
        </div>
      )}
      <TextField label="메모" placeholder="메모 (예: 뛰지 말고 천천히)" value={cue.memo} onSave={(memo) => onEdit({ memo })} />
      {people.filter((p) => cue.moves[p.id]).map((p) => (
        <button key={p.id} onClick={() => onRedraw(p)}>{p.name} 다시 그리기</button>
      ))}
      <div className="cue-order">
        <button disabled={isFirst} onClick={() => onMove(-1)}>위로</button>
        <button disabled={isLast} onClick={() => onMove(1)}>아래로</button>
        <button onClick={onRemove}>줄 지우기</button>
      </div>
    </div>
  );
}

// 적는 동안에는 저장하지 않고, Enter를 누르거나 칸을 벗어날 때 한 번에 바꾼다
function TextField({ label, value, placeholder, onSave }) {
  return (
    <input
      key={value}
      aria-label={label}
      defaultValue={value}
      placeholder={placeholder}
      autoComplete="off"
      onBlur={(e) => e.target.value.trim() !== value && onSave(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) e.target.blur();
      }}
    />
  );
}
