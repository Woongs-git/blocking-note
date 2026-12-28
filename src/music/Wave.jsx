import { memo } from "react";
import { wavePath } from "../model/music/wave.js";

// 노래의 파형. 재생하는 동안 1초에 수십 번 다시 그리지 않게, 소리나 폭이나 자리가 바뀔 때만 그린다(memo)
export default memo(function Wave({ sizes, width, left }) {
  return (
    <svg className="wave" style={{ left }} width={width} viewBox={`0 0 ${sizes.length} 2`} preserveAspectRatio="none" aria-hidden="true">
      <path d={wavePath(sizes)} />
    </svg>
  );
});
