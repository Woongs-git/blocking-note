import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { firstRow } from "../model/panel.js";

const Dot = ({ color }) => <i className="color-dot" style={{ background: color }} />;

export function PersonButton({ person, pressed, onClick, children, style }) {
  return (
    <button aria-pressed={pressed} onClick={onClick} style={style}>
      <Dot color={person.color} />
      {children ?? person.name}
    </button>
  );
}

// 위쪽 배역 줄. 그룹에 든 사람은 숨기고 그룹 버튼 하나로 보여 준다
export default function Cast({ show, selected, group, onSelectPerson, onSelectGroup, onRenameGroup, onEditMembers, onRemoveGroup }) {
  const inGroup = (id) => show.groups.some((g) => g.memberIds.includes(id));
  const alone = show.people.filter((p) => !inGroup(p.id));
  const total = show.groups.length + alone.length;
  const list = useRef(null);
  const [unfolded, setUnfolded] = useState(false);
  const [fit, setFit] = useState(total); // 첫 줄에 들어가는 버튼 수

  // 배역이나 창의 폭이 바뀔 때마다 첫 줄에 몇 개가 들어가는지 다시 센다
  useLayoutEffect(() => {
    const count = () => setFit(firstRow([...list.current.children].map((button) => button.offsetTop)));
    count();
    const observer = new ResizeObserver(count);
    observer.observe(list.current);
    return () => observer.disconnect();
  }, [show.groups, show.people]);

  // 접었을 때 둘째 줄부터는 자리만 두고 감춘다. 자리가 있어야 폭이 바뀔 때 다시 셀 수 있다
  const styleOf = (index) => (!unfolded && index >= fit ? { visibility: "hidden" } : undefined);

  return (
    <>
      <div className={unfolded ? "cast-list" : "cast-list folded"} ref={list}>
        {show.groups.map((g, i) => (
          <GroupButton
            key={g.id}
            style={styleOf(i)}
            group={g}
            people={show.people}
            pressed={group === g}
            selected={selected}
            onSelect={() => onSelectGroup(g)}
            onSelectPerson={onSelectPerson}
            onRename={() => onRenameGroup(g)}
            onEditMembers={() => onEditMembers(g)}
            onRemove={() => onRemoveGroup(g)}
          />
        ))}
        {alone.map((p, i) => (
          <PersonButton key={p.id} style={styleOf(show.groups.length + i)} person={p} pressed={selected.includes(p.id) && !group} onClick={(e) => onSelectPerson(p.id, e.shiftKey)} />
        ))}
      </div>
      {fit < total && (
        <button className="quiet add" aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)}>{unfolded ? "접기 ▴" : `${total - fit}개 더 ▾`}</button>
      )}
    </>
  );
}

// 이름을 누르면 모두 고르고, ▾를 누르면 구성원이 아래로 펼쳐진다
function GroupButton({ style, group, people, pressed, selected, onSelect, onSelectPerson, onRename, onEditMembers, onRemove }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  // 다른 곳을 누르거나 Esc를 누르면 접는다
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    const onKeyDown = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const closeAnd = (action) => () => { setOpen(false); action(); };

  return (
    <span className="group-button" ref={box} style={style}>
      <PersonButton person={group} pressed={pressed} onClick={onSelect}>{group.name} {group.memberIds.length}</PersonButton>
      <button className="more" aria-expanded={open} aria-label={`${group.name} 목록 ${open ? "접기" : "펼치기"}`} onClick={() => setOpen(!open)}>
        {open ? "▴" : "▾"}
      </button>
      {open && (
        <div className="member-list">
          <div className="member-names">
            {group.memberIds.map((id) => (
              <PersonButton key={id} person={people.find((p) => p.id === id)} pressed={selected.includes(id)} onClick={(e) => onSelectPerson(id, e.shiftKey)} />
            ))}
          </div>
          <button onClick={closeAnd(onRename)}>그룹 이름 바꾸기</button>
          <button onClick={closeAnd(onEditMembers)}>구성원 바꾸기</button>
          <button className="danger" onClick={closeAnd(onRemove)}>{group.memberIds.length}명 모두 지우기</button>
        </div>
      )}
    </span>
  );
}
