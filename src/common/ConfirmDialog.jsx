import Modal from "./Modal.jsx";

// 지우기 전에 한 번 묻는 창. 취소가 앞에 있어서, 창이 뜨자마자 Enter를 눌러도 지워지지 않는다
export default function ConfirmDialog({ title, button, onConfirm, onClose, children }) {
  return (
    <Modal title={title} className="confirm" onClose={onClose}>
      <p>{children}</p>
      <div className="answers">
        <button onClick={onClose}>취소</button>
        <button className="danger solid" onClick={() => { onClose(); onConfirm(); }}>{button}</button>
      </div>
    </Modal>
  );
}
