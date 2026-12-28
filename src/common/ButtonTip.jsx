import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { clamp } from "../model/stage/stage.js";

const GAP = 6; // 버튼과 설명 사이, 화면 끝과 설명 사이

// 그림 버튼(IconButton)에 마우스를 올리면 뜨는 설명. 앱에 하나만 두고, 올린 버튼의 data-에서 글을 읽는다
// 브라우저의 기본 도움말(title)은 늦게 뜨고, 단축키를 자판 모양으로 보여 줄 수 없다
export default function ButtonTip() {
  const [target, setTarget] = useState(null);
  const [, redraw] = useState(0);
  const box = useRef(null);

  useEffect(() => {
    const over = (e) => setTarget(e.pointerType === "mouse" ? e.target.closest?.("[data-tip]") ?? null : null);
    const hide = () => setTarget(null);
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerleave", hide);
    window.addEventListener("pointerdown", hide, true);
    window.addEventListener("keydown", hide, true);
    return () => {
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerleave", hide);
      window.removeEventListener("pointerdown", hide, true);
      window.removeEventListener("keydown", hide, true);
    };
  }, []);

  const { tip, keys, hint } = target?.dataset ?? {};

  // 보고 있는 동안 버튼의 글이 바뀌면(저장 중 → 저장됨) 설명도 바꾼다
  useEffect(() => {
    if (!target) return;
    const watch = new MutationObserver(() => redraw((n) => n + 1));
    watch.observe(target, { attributes: true, attributeFilter: ["data-tip", "data-keys", "data-hint"] });
    return () => watch.disconnect();
  }, [target]);

  // 버튼 아래에 띄우고, 자리가 없으면 위에 띄운다. 크기를 알아야 해서 그린 다음에 자리를 정한다
  useLayoutEffect(() => {
    if (!target) return;
    const tip = box.current;
    if (!tip.matches(":popover-open")) tip.showPopover(); // 떠 있는 창(dialog)보다도 위에 그린다
    const button = target.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = tip;
    const below = button.bottom + GAP;
    tip.style.left = `${clamp(button.left + (button.width - width) / 2, GAP, window.innerWidth - width - GAP)}px`;
    tip.style.top = `${below + height + GAP > window.innerHeight ? button.top - height - GAP : below}px`;
  }, [target, tip]);

  if (!target) return null;
  return (
    <div ref={box} className="button-tip" popover="manual" aria-hidden="true">
      <b>{tip}</b>{keys && <kbd>{keys}</kbd>}
      {hint && <p>{hint}</p>}
    </div>
  );
}
