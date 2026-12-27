import IconButton from "../common/IconButton.jsx";
import { FLOW, changeUnit } from "../model/panel.js";

// 막대들 밑의 재생 줄
export default function Player({ speed, canGoBack, canGoNext, canRewind, canForward, onFirst, onPrevious, onToggle, onNext, onSpeed, unit, onUnit, onFit, flowHidden, onToggleFlow }) {
  const playing = speed !== 0;
  return (
    <div className={flowHidden ? "player small" : "player"} role="group" aria-label="재생">
      <IconButton shape="first" name="처음으로" onClick={onFirst} />
      <IconButton shape="previous" name="이전" hint="← 키" disabled={!canGoBack} onClick={onPrevious} />
      <IconButton shape="rewind" name="두 배속으로 뒤로" aria-pressed={speed === -2} disabled={!canRewind} onClick={() => onSpeed(-2)} />
      <IconButton shape={playing ? "pause" : "play"} name={playing ? "멈춤" : "재생"} hint="스페이스" className="main" onClick={onToggle} />
      <IconButton shape="slow" name="절반 빠르기로 재생" aria-pressed={speed === 0.5} disabled={!canForward} onClick={() => onSpeed(0.5)} />
      <IconButton shape="forward" name="두 배속으로 앞으로" aria-pressed={speed === 2} disabled={!canForward} onClick={() => onSpeed(2)} />
      <IconButton shape="next" name="다음" hint="→ 키" disabled={!canGoNext} onClick={onNext} />
      <div className="flow-tools">
        {!flowHidden && (
          <div className="bar-length" role="group" aria-label="막대 길이">
            <span>막대 길이</span>
            <button className="wide" title="장 전체가 한 번에 보이게 막대 길이를 맞춰요" onClick={onFit}>한눈에</button>
            <button aria-label="막대 짧게" title="막대를 짧게 해서 더 넓게 봐요" disabled={unit === FLOW.units[0]} onClick={() => onUnit(changeUnit(unit, -1))}>−</button>
            <button aria-label="막대 길게" title="막대를 길게 해서 자세히 봐요" disabled={unit === FLOW.units.at(-1)} onClick={() => onUnit(changeUnit(unit, 1))}>+</button>
          </div>
        )}
        <IconButton shape={flowHidden ? "showBottom" : "hideBottom"} name={flowHidden ? "막대 칸 보기" : "막대 칸 숨기기"} onClick={onToggleFlow} />
      </div>
    </div>
  );
}
