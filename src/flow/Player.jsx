import IconButton from "../common/IconButton.jsx";
import { KEYS } from "../common/keys.js";

// 막대 칸 위의 재생 줄. rate: 고른 빠르기. timeLine: 막대 칸이 안 보일 때 위에 붙는 얇은 시간 줄
export default function Player({
  playing, rate, canGoBack, canGoNext, onFirst, onPrevious, onToggle, onNext, onRate, onFit, flowHidden, onToggleFlow, presenting, onPresent,
  pinned, onPin, hasMusic, muted, onToggleMuted, metronome, onToggleMetronome, timeLine,
}) {
  return (
    <div className={flowHidden ? "player small" : "player"} role="group" aria-label="재생">
      {timeLine}
      <div className="listen-tools">
        {!flowHidden && <IconButton shape="pin" name={pinned ? "‘지금’ 따라가기 끄기" : "‘지금’ 따라가기"} className={pinned ? "on" : undefined} aria-pressed={pinned} onClick={onPin} />}
        {hasMusic && <IconButton shape={muted ? "soundOff" : "sound"} name={muted ? "음악 소리 켜기" : "음악 소리 끄기"} className={muted ? undefined : "on"} onClick={onToggleMuted} />}
        {hasMusic && <IconButton shape="metronome" name={metronome ? "메트로놈 끄기" : "메트로놈 켜기"} className={metronome ? "on" : undefined} aria-pressed={metronome} onClick={onToggleMetronome} />}
      </div>
      <div className="play-tools">
        <IconButton shape="first" name="처음으로" onClick={onFirst} />
        <IconButton shape="previous" name="이전" keys="←" disabled={!canGoBack} onClick={onPrevious} />
        <IconButton shape={playing ? "pause" : "play"} name={playing ? "멈춤" : "재생"} keys="스페이스" className="main" onClick={onToggle} />
        <IconButton shape="next" name="다음" keys="→" disabled={!canGoNext} onClick={onNext} />
        <button aria-label={`빠르기 ${rate}배`} data-tip={`빠르기 ${rate}배`} data-hint="누를 때마다 1, 2, 3, 4, 0.5배" aria-pressed={rate !== 1} onClick={onRate}>{rate}×</button>
      </div>
      <div className="flow-tools">
        <IconButton shape={presenting ? "close" : "present"} name={presenting ? "무대만 보기 끝내기" : "무대만 보기"} keys={presenting ? "Esc" : undefined} hint={presenting ? undefined : "전체 화면. 스페이스: 재생, ←, →: 하나씩 넘기기"} className="present" onClick={onPresent} />
        {!flowHidden && <IconButton shape="whole" name="한눈에" hint={`장 전체 보기. 막대 길이: 두 손가락 벌리기, ${KEYS.command}+휠`} onClick={onFit} />}
        <IconButton shape={flowHidden ? "showBottom" : "hideBottom"} name={flowHidden ? "막대 칸 보기" : "막대 칸 숨기기"} onClick={onToggleFlow} />
      </div>
    </div>
  );
}
