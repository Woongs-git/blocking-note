import IconButton from "../common/IconButton.jsx";
import InlineForm from "../common/InlineForm.jsx";

// 무대 왼쪽 위에 뜨는 묶음. 무엇을 골랐는지와, 그것으로 할 수 있는 일만 보여 준다
// 무대 위에 떠 있어서, 나타나거나 사라져도 무대가 밀리지 않는다
export default function PickBar({ name, color, actions, form, onCancel, onCloseForm, children }) {
  if (form) {
    return (
      <div className="stage-tools pick-bar">
        <InlineForm key={form.key} label={form.label} start={form.start} button={form.button} onSubmit={form.submit} onClose={onCloseForm} />
      </div>
    );
  }
  if (!name) return null;
  return (
    <div className="stage-tools pick-bar" role="group" aria-label={`고른 것: ${name}`}>
      <b>{color && <i className="color-dot" style={{ background: color }} />}{name}</b>
      {actions.map((a) => <IconButton key={a.label} shape={a.shape} name={a.name ?? a.label} keys={a.keys} text={a.label} className={a.danger ? "labeled danger" : "labeled"} onClick={a.run} />)}
      {children}
      <IconButton shape="close" name="선택 취소" keys="Esc" onClick={onCancel} />
    </div>
  );
}
