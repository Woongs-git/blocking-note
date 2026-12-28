import { useRef, useState } from "react";
import IconButton from "../common/IconButton.jsx";
import { isEnter } from "../model/common/keys.js";
import { MAX_SIZE, MIN_SIZE, fullPiece } from "../model/stage/piece.js";

const SHAPES = [["box", "네모"], ["round", "원"], ["free", "직접 그리기"]];

function SnapButton({ snap, onSnap }) {
  return <button className="snap" aria-pressed={snap} title="자리와 크기를 0.5m 단위로 맞춤" onClick={onSnap}>0.5m 맞춤</button>;
}

// "+ 대도구"를 눌렀을 때: 무엇을 그릴지 고른다
export function DrawBar({ shape, onShape, snap, onSnap, onCancel }) {
  return (
    <div className="stage-tools pick-bar" role="group" aria-label="대도구 그리기">
      {SHAPES.map(([key, name]) => <button key={key} aria-pressed={shape === key} onClick={() => onShape(key)}>{name}</button>)}
      <i className="divider" />
      <SnapButton snap={snap} onSnap={onSnap} />
      <IconButton shape="close" name="그리기 그만두기" keys="Esc" onClick={onCancel} />
    </div>
  );
}

// 적는 동안에는 적은 글자를 그대로 보여 주고, 읽을 수 있는 값이면 바로 무대에 반영한다
function Field({ label, value, read, onChange, ...rest }) {
  const [text, setText] = useState(null); // null이면 고치는 중이 아니다
  const session = useRef(null); // 이 칸을 한 번 고치는 동안을 되돌리기 하나로 묶는 이름표

  return (
    <input
      aria-label={label}
      value={text ?? value}
      autoComplete="off"
      onFocus={(e) => { session.current = crypto.randomUUID(); e.target.select(); }}
      onChange={(e) => {
        setText(e.target.value);
        const next = read(e.target.value);
        if (next !== null) onChange(next, session.current);
      }}
      onBlur={() => setText(null)}
      onKeyDown={(e) => { if (isEnter(e.nativeEvent) || (e.key === "Escape" && !e.nativeEvent.isComposing)) { e.stopPropagation(); e.target.blur(); } }}
      {...rest}
    />
  );
}

const readName = (text) => text.trim() || null;
const readSize = (text) => (Number(text) >= MIN_SIZE ? Math.min(MAX_SIZE, Number(text)) : null);
const readAngle = (text) => (text.trim() === "" || !Number.isFinite(Number(text)) ? null : ((Number(text) % 360) + 360) % 360);

// moving이면 끌 때 자리가 바뀌는 대신 움직이는 길이 그려진다
// 대도구를 골랐을 때: 이름, 크기, 방향을 고치고 복사하고 지운다. fresh면 방금 그린 것이라 이름부터 적게 한다. low면 무대가 좁을 때 아래쪽에 뜬다
export default function PieceBar({ piece: saved, fresh, low, snap, onSnap, moving, onMoving, onChange, onCopy, onRemove, onCancel }) {
  const piece = fullPiece(saved);
  const show = (n) => Math.round(n * 100) / 100;
  const size = { type: "number", min: MIN_SIZE, max: MAX_SIZE, step: 0.1, read: readSize };
  return (
    <div className={low ? "stage-tools pick-bar piece-bar low" : "stage-tools pick-bar piece-bar"} role="group" aria-label={`고른 것: ${piece.name}`}>
      <Field label="대도구 이름" className="piece-name" autoFocus={fresh} value={piece.name} read={readName} onChange={(name, key) => onChange({ name }, key)} />
      <label>가로 <Field label="가로(미터)" {...size} value={show(piece.w)} onChange={(w, key) => onChange({ w }, key)} />m</label>
      <label>깊이 <Field label="깊이(미터)" {...size} value={show(piece.d)} onChange={(d, key) => onChange({ d }, key)} />m</label>
      <label>방향 <Field label="방향(도)" type="number" step="15" value={show(piece.angle)} read={readAngle} onChange={(angle, key) => onChange({ angle }, key)} />°</label>
      <SnapButton snap={snap} onSnap={onSnap} />
      <IconButton shape="route" name="이동" hint="켠 뒤 끌기: ‘지금’부터 이동하는 길 그리기" text="이동" className="labeled" aria-pressed={moving} onClick={onMoving} />
      <IconButton shape="copy" name="하나 더" hint="복제" text="하나 더" className="labeled" onClick={onCopy} />
      <IconButton shape="trash" name={`${piece.name} 삭제`} keys="Delete" text="삭제" className="labeled danger" onClick={onRemove} />
      <IconButton shape="close" name="선택 취소" keys="Esc" onClick={onCancel} />
    </div>
  );
}
