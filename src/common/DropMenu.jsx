import { useRef } from "react";
import IconButton from "./IconButton.jsx";

// 누르면 아래로 내려오는 메뉴. 밖을 누르거나 Esc를 누르면 브라우저가 닫아 준다(popover)
// children(close): 메뉴 안의 것. 일을 고른 뒤 close()로 닫는다. 나머지는 IconButton에 그대로 넘긴다
export default function DropMenu({ id, className = "", children, ...button }) {
  const menu = useRef(null);

  function place(e) {
    if (e.newState !== "open") return;
    const box = menu.current.previousElementSibling.getBoundingClientRect();
    menu.current.style.top = `${box.bottom + 4}px`;
    menu.current.style.right = `${document.documentElement.clientWidth - box.right}px`;
  }

  return (
    <>
      <IconButton {...button} className={`quiet ${className}`} popoverTarget={id} />
      <div id={id} className="drop-menu" popover="auto" ref={menu} onBeforeToggle={place}>
        {children(() => menu.current.hidePopover())}
      </div>
    </>
  );
}
