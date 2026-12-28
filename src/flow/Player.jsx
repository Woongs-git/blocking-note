import IconButton from "../common/IconButton.jsx";
import { KEYS } from "../common/keys.js";
import { FLOW, changeUnit } from "../model/panel.js";

// 막대들 밑의 재생 줄
export default function Player({ speed, canGoBack, canGoNext, canRewind, canForward, onFirst, onPrevious, onToggle, onNext, onSpeed, unit, onUnit, onFit, flowHidden, onToggleFlow }) {
  const playing = speed !== 0;
  return (
    <div className={flowHidden ? "player small" : "player"} role="group" aria-label="재생">
      <IconButton shape="first" name="처음으로" onClick={onFirst} />
      <IconButton shape="previous" name="이전" keys="←" disabled={!canGoBack} onClick={onPrevious} />
      <IconButton shape="rewind" name="빠르게 뒤로" hint="누를 때마다 2, 3, 4배" text={speed < 0 && `${-speed}×`} aria-pressed={speed < 0} disabled={!canRewind} onClick={() => onSpeed("rewind")} />
      <IconButton shape={playing ? "pause" : "play"} name={playing ? "멈춤" : "재생"} keys="스페이스" className="main" onClick={onToggle} />
      <IconButton shape="slow" name="절반 빠르기로 재생" aria-pressed={speed === 0.5} disabled={!canForward} onClick={() => onSpeed("slow")} />
      <IconButton shape="forward" name="빠르게 앞으로" hint="누를 때마다 2, 3, 4배" text={speed > 1 && `${speed}×`} aria-pressed={speed > 1} disabled={!canForward} onClick={() => onSpeed("forward")} />
      <IconButton shape="next" name="다음" keys="→" disabled={!canGoNext} onClick={onNext} />
      <div className="flow-tools">
        {!flowHidden && (
          <div className="bar-length" role="group" aria-label="막대 길이">
            <span>막대 길이</span>
            <IconButton shape="whole" name="한눈에" hint={`막대 길이: 두 손가락 벌리기, ${KEYS.command}+휠`} text="한눈에" className="wide labeled" onClick={onFit} />
            <button aria-label="막대 짧게" title="막대 짧게 (넓은 구간 보기)" disabled={unit === FLOW.units[0]} onClick={() => onUnit(changeUnit(unit, -1))}>−</button>
            <button aria-label="막대 길게" title="막대 길게 (자세히 보기)" disabled={unit === FLOW.units.at(-1)} onClick={() => onUnit(changeUnit(unit, 1))}>+</button>
          </div>
        )}
        <IconButton shape={flowHidden ? "showBottom" : "hideBottom"} name={flowHidden ? "막대 칸 보기" : "막대 칸 숨기기"} onClick={onToggleFlow} />
      </div>
    </div>
  );
}
