import { useEffect, useRef, useState } from "react";
import IconButton from "../common/IconButton.jsx";
import { clamp } from "../model/stage/stage.js";

// 맨 윗줄의 장 버튼들. 다 안 보이면 옆으로 넘기고, 가려진 장이 있는 쪽에 ‹ ›가 나온다. 장을 끌면 순서가 바뀐다
const EDGE = 44; // 끌다가 줄의 끝에 이만큼(픽셀) 다가가면 저절로 넘어간다

export default function ActTabs({ acts, actIndex, joined, onPick, onMove, onAdd, onJoin, onRemove }) {
  const tabs = useRef(null);
  const [hidden, setHidden] = useState({ left: false, right: false }); // 가려진 장이 있는 쪽

  const [drag, setDrag] = useState(null); // 끄는 중인 장 { from, dx: 끈 거리, line: 놓일 틈의 자리 }
  const dragged = useRef(false); // 끌고 나서 놓을 때의 클릭으로 장이 바뀌지 않게

  function startDrag(e, from) {
    if (e.button !== 0 || acts.length === 1) return;
    const list = tabs.current;
    const buttons = [...list.querySelectorAll("button")];
    const box = list.getBoundingClientRect();
    const spotOf = (x) => x - box.left + list.scrollLeft; // 넘긴 만큼을 더한, 줄 안에서의 자리
    const start = spotOf(e.clientX);
    const end = buttons.at(-1).offsetLeft + buttons.at(-1).offsetWidth;
    const { offsetLeft, offsetWidth } = buttons[from];
    let x = e.clientX;
    let gap = from;

    function follow() {
      const spot = spotOf(x);
      if (!dragged.current && Math.abs(spot - start) < 5) return; // 손이 조금 떨린 것
      dragged.current = true;
      gap = buttons.filter((b) => b.offsetLeft + b.offsetWidth / 2 < spot).length;
      const after = buttons[gap];
      const dx = clamp(spot - start, -offsetLeft, end - offsetLeft - offsetWidth); // 줄 밖으로 나가면 줄이 끝없이 길어진다
      setDrag({ from, dx, line: after ? Math.max(0, after.offsetLeft - 2) : end - 3 });
    }
    const roll = setInterval(() => {
      const way = x < box.left + EDGE ? -1 : x > box.right - EDGE ? 1 : 0;
      if (!dragged.current || way === 0) return;
      list.scrollLeft += way * 8;
      follow();
    }, 16);
    const move = (ev) => { x = ev.clientX; follow(); };
    const stop = (ev) => {
      clearInterval(roll);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      setDrag(null);
      const to = gap > from ? gap - 1 : gap; // 끌던 장이 빠지면 뒤의 틈은 하나씩 당겨진다
      if (ev.type === "pointerup" && dragged.current && to !== from) onMove(from, to);
      setTimeout(() => { dragged.current = false; }); // 놓을 때의 클릭이 지나간 뒤에
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  function moveByKey(e, from) {
    const to = from + ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0);
    if (!e.altKey || to === from) return;
    e.preventDefault();
    e.stopPropagation(); // ←, →는 원래 대사를 넘긴다
    if (!acts[to]) return;
    onMove(from, to);
    setTimeout(() => tabs.current?.children[to].focus()); // 자리를 옮기면 커서가 풀린다
  }

  function look() {
    const { scrollLeft, clientWidth, scrollWidth } = tabs.current;
    const next = { left: scrollLeft > 1, right: scrollLeft + clientWidth < scrollWidth - 1 };
    setHidden((now) => (now.left === next.left && now.right === next.right ? now : next));
  }

  // 창의 폭이 바뀔 때
  useEffect(() => {
    const watcher = new ResizeObserver(look);
    watcher.observe(tabs.current);
    return () => watcher.disconnect();
  }, []);

  // 고른 장은 늘 보이게
  useEffect(() => {
    tabs.current.children[actIndex]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    look();
  }, [actIndex, acts.length]);

  const slide = (way) => tabs.current.scrollBy({ left: way * tabs.current.clientWidth * 0.7, behavior: "smooth" });

  return (
    <nav className="acts" aria-label="장">
      <div className="act-list">
        <div ref={tabs} onScroll={look}>
          {acts.map((a, i) => (
            <button
              key={a.id}
              aria-pressed={i === actIndex}
              data-tip={acts.length > 1 ? `${i + 1}장` : undefined}
              data-hint="끌기: 순서 바꾸기"
              className={drag?.from === i ? "dragged" : undefined}
              style={drag?.from === i ? { translate: `${drag.dx}px` } : undefined}
              onPointerDown={(e) => startDrag(e, i)}
              onKeyDown={(e) => moveByKey(e, i)}
              onClick={() => !dragged.current && onPick(i)}
            >
              {i + 1}장
            </button>
          ))}
          {drag && <i className="drop-line" style={{ left: drag.line }} />}
        </div>
        {hidden.left && <IconButton shape="previous" name="앞의 장 보기" className="slide" onClick={() => slide(-1)} />}
        {hidden.right && <IconButton shape="next" name="뒤의 장 보기" className="slide right" onClick={() => slide(1)} />}
      </div>
      <IconButton shape="add" name="새 장" onClick={onAdd} />
      {!joined && <IconButton shape="join" name={`${actIndex}장이 끝난 자리에서 시작`} hint="모든 배역과 대도구의 시작 자리를 바꿈" text="앞 장에 잇기" className="labeled" onClick={onJoin} />}
      {acts.length > 1 && <IconButton shape="trash" name={`${actIndex + 1}장 삭제`} onClick={onRemove} />}
    </nav>
  );
}
