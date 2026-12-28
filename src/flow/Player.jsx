import IconButton from "../common/IconButton.jsx";
import { KEYS } from "../common/keys.js";

// 막대들 밑의 재생 줄. rate: 고른 빠르기
export default function Player({ playing, rate, canGoBack, canGoNext, onFirst, onPrevious, onToggle, onNext, onRate, onFit, flowHidden, onToggleFlow, presenting, onPresent }) {
  return (
    <div className={flowHidden ? "player small" : "player"} role="group" aria-label="재생">
      <IconButton shape="first" name="처음으로" onClick={onFirst} />
      <IconButton shape="previous" name="이전" keys="←" disabled={!canGoBack} onClick={onPrevious} />
      <IconButton shape={playing ? "pause" : "play"} name={playing ? "멈춤" : "재생"} keys="스페이스" className="main" onClick={onToggle} />
      <IconButton shape="next" name="다음" keys="→" disabled={!canGoNext} onClick={onNext} />
      <button aria-label={`빠르기 ${rate}배`} data-tip={`빠르기 ${rate}배`} data-hint="누를 때마다 1, 2, 3, 4, 0.5배" aria-pressed={rate !== 1} onClick={onRate}>{rate}×</button>
      <div className="flow-tools">
        <IconButton shape={presenting ? "close" : "present"} name={presenting ? "무대만 보기 끝내기" : "무대만 보기"} keys={presenting ? "Esc" : undefined} hint={presenting ? undefined : "전체 화면. 스페이스: 재생, ←, →: 하나씩 넘기기"} className="present" onClick={onPresent} />
        {!flowHidden && <IconButton shape="whole" name="한눈에" hint={`장 전체 보기. 막대 길이: 두 손가락 벌리기, ${KEYS.command}+휠`} onClick={onFit} />}
        <IconButton shape={flowHidden ? "showBottom" : "hideBottom"} name={flowHidden ? "막대 칸 보기" : "막대 칸 숨기기"} onClick={onToggleFlow} />
      </div>
    </div>
  );
}
