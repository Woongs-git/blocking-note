import { useEffect, useRef, useState } from "react";
import { applyChange, undoChange } from "../model/show/history.js";
import { totalOf } from "../model/flow/flow.js";
import { groupOf, joinActs } from "../model/show/show.js";
import { nowIn, readView } from "../model/show/view.js";

// 보던 곳은 공연의 내용이 아니라서 따로 둔다. sessionStorage는 새로고침해도 남고, 탭을 닫으면 사라진다
const viewKey = (show) => `blocking-note-view-${show.id}`;
function loadView(show) {
  try {
    return readView(show, sessionStorage.getItem(viewKey(show)));
  } catch {
    return readView(show, null);
  }
}

// 공연이 새 id로 옮겨 가도 보던 장과 때에서 이어서 본다
export function copyView(fromId, toId) {
  try {
    sessionStorage.setItem(viewKey({ id: toId }), sessionStorage.getItem(viewKey({ id: fromId })) ?? "null");
  } catch {
    // 처음부터 보일 뿐이다
  }
}

// 열어 둔 공연 하나를 갖고 있는 곳. 공연을 고치는 일은 모두 change() 하나를 지난다.
export function useEditor(opened, onSave) {
  const [state, setState] = useState(() => ({ show: opened, ...loadView(opened), past: [] }));
  const [chosen, setSelected] = useState([]); // 고른 사람들의 id. 마지막 사람이 클릭으로 갈 때의 기준이다
  const [chosenPieces, setChosenPieces] = useState([]); // 배역과 함께 고른 대도구들의 id
  const [groupId, setGroupId] = useState(null); // 마지막에 누른 그룹
  const [picked, setPicked] = useState(null); // 고른 막대나 대도구나 노래. { kind: "item" | "piece" | "song", id } 또는 여러 막대 { kind: "items", ids }
  const [message, say] = useState("");

  const { show, actIndex, now } = state;
  const act = show.acts[actIndex];
  const total = totalOf(act.items);

  // 되돌리거나 지워서 없어진 것이 골라져 있을 수 있으니, 쓰기 전에 늘 확인한다
  const selected = chosen.filter((id) => show.people.some((p) => p.id === id));
  const joined = selected.length > 0 ? chosenPieces.filter((id) => act.setPieces.some((p) => p.id === id)) : [];
  const pickedItem = picked?.kind === "item" ? act.items.find((i) => i.id === picked.id) ?? null : null;
  const pickedPiece = picked?.kind === "piece" ? act.setPieces.find((p) => p.id === picked.id) ?? null : null;

  const pickedSong = picked?.kind === "song" ? act.items.find((i) => i.id === picked.id) ?? null : null; // 지우려고 고른 노래

  const pickedItems = picked?.kind === "items" ? act.items.filter((i) => picked.ids.includes(i.id)) : []; // 함께 잡은 막대들

  // 공연이 바뀔 때마다 저장한다. 열기만 했을 때는 저장하지 않는다
  const savedShow = useRef(opened);
  useEffect(() => {
    if (savedShow.current === show) return;
    savedShow.current = show;
    onSave(show);
  }, [show]);

  useEffect(() => {
    try {
      sessionStorage.setItem(viewKey(show), JSON.stringify({ actIndex, now }));
    } catch {
      // 기억하지 못해도 처음부터 보일 뿐이다
    }
  }, [actIndex, now]);

  const setNow = (time) => setState((s) => ({ ...s, now: time }));

  // 막대가 시작하는 때로 간다. 적던 대사가 방금 저장되어 막대가 밀렸을 수 있어서, 지금의 자리를 찾는다
  const goToItem = (id) => setState((s) => ({ ...s, now: s.show.acts[s.actIndex].items.find((i) => i.id === id)?.t ?? s.now }));

  function select(ids, fromGroupId = null, pieceIds = []) {
    setSelected(ids);
    setChosenPieces(pieceIds);
    setGroupId(fromGroupId);
  }

  function goToAct(index) {
    setState((s) => ({ ...s, actIndex: index, now: 0 }));
    select([]);
    setPicked(null);
  }

  function undo() {
    setState(undoChange);
    setPicked(null);
  }

  return {
    show, act, actIndex, now, total, setNow, goToItem, goToAct,
    selected, joined, select, group: groupOf(show, selected, groupId),
    picked, setPicked, pickedItem, pickedPiece, pickedSong, pickedItems,
    message, say,
    // fn: ({ show, actIndex, now }) => 바뀐 것만
    change: (fn, key) => setState((s) => {
      const changed = { ...s, ...fn(s) };
      const next = { ...changed, show: joinActs(s.show, changed.show) };
      return applyChange(s, { ...next, now: nowIn(next.show, next.actIndex, next.now) }, key);
    }),
    undo, canUndo: state.past.length > 0,
  };
}
