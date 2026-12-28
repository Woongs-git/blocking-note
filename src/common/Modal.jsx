import IconButton from "./IconButton.jsx";
import { useEffect, useRef } from "react";

// 화면 위에 뜨는 창. 뒤의 화면은 눌리지 않고, X나 Esc로 닫힌다.
// X를 맨 뒤에 적어서, 창이 뜰 때 커서는 전처럼 첫 칸이나 "취소"에 간다
export default function Modal({ title, className = "", onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);
  return (
    <dialog ref={dialog} className={`modal ${className}`} aria-label={title} onClose={onClose}>
      <h2>{title}</h2>
      {children}
      <IconButton shape="close" name="닫기" keys="Esc" type="button" className="close" onClick={() => dialog.current.close()} />
    </dialog>
  );
}
