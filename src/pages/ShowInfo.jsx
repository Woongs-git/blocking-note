import { useRef, useState } from "react";
import Modal from "../common/Modal.jsx";
import StageFloor from "../stage/StageFloor.jsx";
import { FULL, viewBox } from "../model/stage/camera.js";
import { stageProblem } from "../model/show/show.js";
import { wingsOf } from "../model/stage/stage.js";

const FIRST_ROLES = ["연출", "음악감독", "안무"];
const ROLES = ["연출", "조연출", "음악감독", "안무", "무대감독", "무대디자인", "조명디자인", "음향디자인", "의상디자인", "극작"];
const newRow = (role = "", name = "") => ({ key: crypto.randomUUID(), role, name });

// 공연 정보 창. show가 null이면 새 공연을 만드는 창이다.
export default function ShowInfo({ show, onSave, onClose }) {
  const fields = { title: useRef(null), width: useRef(null), depth: useRef(null), wingLeft: useRef(null), wingRight: useRef(null) };
  const [title, setTitle] = useState(show?.title ?? "");
  const [size, setSize] = useState(() => {
    const before = show?.stage ?? { width: 12, depth: 8 };
    const { left, right } = wingsOf(before);
    return { width: String(before.width), depth: String(before.depth), wingLeft: String(left), wingRight: String(right) };
  });
  const [staff, setStaff] = useState(() =>
    show?.staff.length ? show.staff.map((s) => newRow(s.role, s.name)) : FIRST_ROLES.map((role) => newRow(role)),
  );
  const [problem, setProblem] = useState("");

  const stage = { width: Number(size.width), depth: Number(size.depth), wingLeft: Number(size.wingLeft), wingRight: Number(size.wingRight) }; // 칸에 적힌 것은 글자라서 숫자로 바꾼다
  const wrongSize = stageProblem(stage);

  function complain(text, field) {
    setProblem(text);
    fields[field].current.focus();
  }

  function submit(e) {
    e.preventDefault();
    if (!title.trim()) return complain("공연 제목 입력 필요", "title");
    if (wrongSize) return complain("무대 크기 범위: 폭 3~40m, 깊이 3~30m, 윙 1~10m", wrongSize);
    onSave({ title: title.trim(), stage, staff: staff.map(({ role, name }) => ({ role, name })) });
    onClose();
  }

  const editRow = (key, changes) => setStaff((rows) => rows.map((r) => (r.key === key ? { ...r, ...changes } : r)));

  return (
    <Modal title={show ? "공연 정보" : "새 공연"} className="info" onClose={onClose}>
      <form noValidate onSubmit={submit} onChange={() => setProblem("")}>
        <label className="field">
          <b>공연 제목</b>
          <input ref={fields.title} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 햄릿" autoComplete="off" />
        </label>

        <fieldset>
          <legend>무대 크기</legend>
          <div className="size">
            <div className="numbers">
              {[["width", "폭", 3, 40], ["depth", "깊이", 3, 30], ["wingLeft", "하수 윙", 1, 10], ["wingRight", "상수 윙", 1, 10]].map(([name, label, min, max]) => (
                <label key={name}>
                  {label}{" "}
                  <input
                    ref={fields[name]}
                    type="number"
                    min={min}
                    max={max}
                    step="0.5"
                    value={size[name]}
                    onChange={(e) => setSize({ ...size, [name]: e.target.value })}
                  />{" "}
                  m
                </label>
              ))}
            </div>
            <svg className="mini" viewBox={wrongSize ? undefined : viewBox(FULL, stage)} aria-hidden="true">
              {!wrongSize && <StageFloor stage={stage} />}
            </svg>
          </div>
        </fieldset>

        <fieldset>
          <legend>함께하는 사람</legend>
          {staff.map((row) => (
            <div key={row.key} className="staff">
              <input list="roles" aria-label="역할" placeholder="역할" autoComplete="off" value={row.role} onChange={(e) => editRow(row.key, { role: e.target.value })} />
              <input aria-label="이름" placeholder="이름" autoComplete="off" value={row.name} onChange={(e) => editRow(row.key, { name: e.target.value })} />
              <button type="button" onClick={() => setStaff(staff.filter((r) => r !== row))}>삭제</button>
            </div>
          ))}
          <datalist id="roles">{ROLES.map((role) => <option key={role} value={role} />)}</datalist>
          <button type="button" onClick={() => setStaff([...staff, newRow()])}>+ 역할 더하기</button>
        </fieldset>

        <p className="problem" role="alert">{problem}</p>
        <div className="answers">
          <button type="button" onClick={onClose}>취소</button>
          <button className="main">{show ? "저장하기" : "공연 만들기"}</button>
        </div>
      </form>
    </Modal>
  );
}
