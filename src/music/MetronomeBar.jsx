import IconButton from "../common/IconButton.jsx";
import { BPM, readBpm, readFirstBeat } from "../model/music/metronome.js";
import { fullOf } from "../model/music/songs.js";

// "음악" 앞의 ▸를 누르면 음악 줄 바로 아래에 나오는 작은 줄. 노래마다 빠르기와 첫 박 자리를 정한다. 숫자는 Enter를 누르거나 칸을 떠날 때 바뀐다
const NUDGE = 0.05; // 초. 첫 박을 한 번에 옮기는 만큼. 누르는 손은 귀보다 조금 늦어서 다듬을 수 있어야 한다

// 숫자를 적는 칸. onSave는 새 글을 받아, 칸에 다시 보여 줄 글을 돌려준다
function NumberInput({ text, name, mode, onSave }) {
  function save(e) {
    if (e.target.value !== text) e.target.value = onSave(e.target.value); // 누르기만 하고 떠나면 그대로 둔다
  }
  return <input key={text} inputMode={mode} defaultValue={text} aria-label={name} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }} />;
}

export default function MetronomeBar({ song, onBpm, onFirstBeat, onFirstBeatNow }) {
  const bpm = readBpm(song.bpm);
  const { firstBeat = 0 } = song;
  function saveBpm(text) {
    const next = readBpm(text, bpm);
    if (next !== bpm) onBpm(next);
    return String(next);
  }
  function saveFirstBeat(text) {
    const next = readFirstBeat(text, firstBeat, fullOf(song));
    if (next !== firstBeat) onFirstBeat(next);
    return next.toFixed(2);
  }
  return (
    <div className="metronome-bar" role="group" aria-label={`${song.name}의 박자`}>
      <div className="stepper" title={`${song.name}: 1분에 몇 박인지 (4/4박자)`}>
        <button aria-label="느리게" title="느리게" disabled={bpm <= BPM.min} onClick={() => onBpm(bpm - 1)}>−</button>
        <label><NumberInput key={song.id} text={String(bpm)} name="1분에 몇 박" mode="numeric" onSave={saveBpm} />박</label>
        <button aria-label="빠르게" title="빠르게" disabled={bpm >= BPM.max} onClick={() => onBpm(bpm + 1)}>+</button>
      </div>
      <span title="메트로놈이 울리기 시작하는 곳">첫 박</span>
      <div className="stepper">
        <button aria-label="첫 박을 앞으로" title="첫 박을 조금 앞으로" disabled={firstBeat <= 0} onClick={() => onFirstBeat(Math.max(0, firstBeat - NUDGE))}>−</button>
        <label><NumberInput key={song.id} text={firstBeat.toFixed(2)} name="첫 박이 노래의 몇 초인지" mode="decimal" onSave={saveFirstBeat} />초</label>
        <button aria-label="첫 박을 뒤로" title="첫 박을 조금 뒤로" onClick={() => onFirstBeat(firstBeat + NUDGE)}>+</button>
        <IconButton shape="flag" name="‘지금’을 첫 박으로" hint="재생 중에도 가능" text="지금" className="labeled" onClick={onFirstBeatNow} />
      </div>
    </div>
  );
}
