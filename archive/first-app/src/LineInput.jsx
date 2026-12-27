import { PersonButton } from "./Toolbar.jsx";

// 대사 칸. 어느 줄에 붙는지 칸 위에 적어 준다.
export default function LineInput({ inputRef, rowNumber, people, speakerId, onChooseSpeaker, onSubmit }) {
  const attaching = rowNumber !== null; // 대사가 없는 줄을 보고 있으면 그 번호, 아니면 null

  function onKeyDown(e) {
    // 한글은 글자를 조합하는 중에도 Enter가 들어온다. 이때 넣으면 대사가 두 번 들어갈 수 있다.
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    onSubmit();
  }

  return (
    <div className="line-input">
      <div className="people" role="group" aria-label="말하는 사람">
        <span>말하는 사람</span>
        {people.map((p) => (
          <PersonButton key={p.id} person={p} pressed={p.id === speakerId} onClick={() => onChooseSpeaker(p.id)} />
        ))}
        <button className="person" aria-pressed={speakerId === null} title="카운트나 음악" onClick={() => onChooseSpeaker(null)}>
          없음
        </button>
      </div>
      <label htmlFor="line">{attaching ? `${rowNumber}번 동선의 대사` : "새 대사"}</label>
      <input
        id="line"
        ref={inputRef}
        autoComplete="off"
        placeholder={attaching ? "없으면 비워 두기" : "대사나 카운트를 적고 Enter"}
        onKeyDown={onKeyDown}
      />
      {attaching && <button className="new-row" onClick={() => onSubmit({ newRow: true })}>새 줄에 적기</button>}
    </div>
  );
}
