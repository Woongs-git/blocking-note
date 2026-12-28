import { useRef } from "react";
import Wave from "../music/Wave.jsx";
import { isEnter } from "../model/common/keys.js";
import { timeAtSecond } from "../model/flow/flow.js";
import { marksIn } from "../model/music/songs.js";
import { PER_SECOND } from "../model/music/wave.js";

const NOTES = {
  receiving: { text: "음악 받는 중" },
  missing: { text: "음악 파일 없음. 눌러서 선택", tip: "누르기: 음악 파일 선택" },
  unreached: { text: "음악 받지 못함. 눌러서 다시 받기", tip: "누르기: 다시 받기" },
};

// 노래 막대. 어디를 잡고 끌어도 좌우로 옮겨진다. 누르기만 하면 "지금"이 그리로 가고 노래가 골라져서, Delete로 뺄 수 있다
// 제목은 막대에 마우스를 올리면 나온다. 서버에도 파일이 없으면 이름표를 눌러 고르고, 받지 못했으면 눌러서 다시 받는다
// shape: 지금 보일 모양. 끄는 중이면 바뀌는 자리와 길이다. step: 눈금이 몇 초마다인지. place: 때 → 화면의 자리
// onGrab(e, 끌지 않고 눌렀을 때 할 일): 막대를 잡았다. onPress: 막대의 그 자리를 눌렀다
export default function SongBar({ song, shape, sound, muted, picked, unit, step, place, onGrab, onGrabEnd, onPress, onPressMark, onPick, onOpen }) {
  const { status, wave } = sound ?? {};
  const note = NOTES[status]; // 소리가 없는 까닭. 있으면 제목 대신 보인다
  const openable = status === "missing" || status === "unreached";
  const { t, d, from = song.from ?? 0 } = shape;
  const skipped = timeAtSecond(from) * unit; // 앞에서 덜어 낸 만큼의 폭
  const stepWidth = timeAtSecond(step) * unit;
  const wide = d * unit > 40; // 멀리서 보면 양 끝을 잡을 자리가 없다
  const className = ["song", muted && "muted", picked && "picked"].filter(Boolean).join(" ");
  const marks = marksIn({ ...song, t, d, from });
  const onKey = (run) => (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    run();
  };
  return (
    <div className={className} style={{ ...place(t, t + d), "--step": `${stepWidth}px`, "--skipped": `${skipped % stepWidth}px` }} onPointerDown={(e) => onGrab(e, () => onPress(e))}>
      {wave && <Wave sizes={wave} width={timeAtSecond(wave.length / PER_SECOND) * unit} left={-skipped} />}
      <button
        aria-label={`음악 ${song.name}`}
        title={openable ? note.tip : "끌기: 안의 이동과 함께 이동\n양 끝 끌기: 앞뒤 자르기\nS: ‘지금’에서 나누기 / Delete: 삭제"}
        onPointerDown={openable ? (e) => onGrab(e, onOpen) : undefined}
        onKeyDown={onKey(openable ? onOpen : onPick)}
      >
        {note ? `${song.name}: ${note.text}` : <>♪<span className="song-title"> {song.name}</span></>}
      </button>
      {marks.map((mark, i) => (
        <button
          key={mark.at}
          className="mark"
          style={{ left: (mark.t - t) * unit, maxWidth: ((marks[i + 1]?.t ?? t + d) - mark.t) * unit - 2 }}
          title={`${mark.name}: 누르기: ‘지금’을 여기로 이동 / 수정: 이름표 버튼`}
          onPointerDown={(e) => onGrab(e, () => onPressMark(mark))}
          onKeyDown={onKey(() => onPressMark(mark))}
        >
          {mark.name}
        </button>
      ))}
      {wide && <i className="grip start" title="끌기: 앞부분 자르기" onPointerDown={(e) => onGrabEnd(e, "start")} />}
      {wide && <i className="grip" title="끌기: 뒷부분 자르기" onPointerDown={(e) => onGrabEnd(e, "end")} />}
    </div>
  );
}

// 구간의 이름을 적는 작은 칸. Enter를 누르거나 칸을 떠나면 저장하고, Esc면 그만둔다(null)
// ⌘S로 저장하는 중이면(data-keep) 저장만 하고 칸은 남긴다(onKeep)
export function MarkInput({ name, left, onKeep, onDone }) {
  const done = useRef(false); // 칸이 사라지면서 또 저장하지 않게
  function finish(text) {
    if (done.current) return;
    done.current = true;
    onDone(text);
  }
  function onKeyDown(e) {
    if (isEnter(e.nativeEvent)) finish(e.target.value);
    if (e.key !== "Escape") return;
    e.stopPropagation(); // 고른 음악까지 놓지 않게
    finish(null);
  }
  return (
    <input
      autoFocus
      className="mark-input"
      style={{ left }}
      defaultValue={name}
      maxLength={20}
      aria-label="구간 이름"
      placeholder="예: 후렴"
      onFocus={(e) => e.target.select()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={onKeyDown}
      onBlur={(e) => ("keep" in e.target.dataset ? onKeep : finish)(e.target.value)}
    />
  );
}
