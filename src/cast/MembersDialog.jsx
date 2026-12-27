import { useState } from "react";
import Modal from "../common/Modal.jsx";

export default function MembersDialog({ group, people, onSubmit, onClose }) {
  const [ids, setIds] = useState(group.memberIds);
  const toggle = (id) => setIds(ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);

  return (
    <Modal title={`${group.name} 구성원`} onClose={onClose}>
      <p>바꾼 뒤에 만드는 막대부터 적용돼요. 이미 만든 막대는 그대로예요.</p>
      <div className="member-checks">
        {people.map((p) => (
          <label key={p.id}>
            <input type="checkbox" checked={ids.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name}
          </label>
        ))}
      </div>
      <button className="main" disabled={ids.length < 2} onClick={() => { onSubmit(ids); onClose(); }}>저장하기</button>{" "}
      <button onClick={onClose}>취소</button>
      {ids.length < 2 && <span className="problem"> 두 명 이상 골라 주세요</span>}
    </Modal>
  );
}
