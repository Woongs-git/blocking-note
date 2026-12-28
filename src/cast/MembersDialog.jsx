import { useState } from "react";
import Modal from "../common/Modal.jsx";

export default function MembersDialog({ group, people, onSubmit, onClose }) {
  const [ids, setIds] = useState(group.memberIds);
  const toggle = (id) => setIds(ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);

  return (
    <Modal title={`${group.name} 구성원`} onClose={onClose}>
      <p>변경 후 만드는 막대부터 적용. 기존 막대는 유지</p>
      <div className="member-checks">
        {people.map((p) => (
          <label key={p.id}>
            <input type="checkbox" checked={ids.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name}
          </label>
        ))}
      </div>
      <div className="answers">
        {ids.length < 2 && <span className="bad">두 명 이상 선택</span>}
        <button onClick={onClose}>취소</button>
        <button className="main" disabled={ids.length < 2} onClick={() => { onSubmit(ids); onClose(); }}>저장하기</button>
      </div>
    </Modal>
  );
}
