import { useEffect, useState } from "react";
import { applyChange, undoChange } from "./model/history.js";
import { validSelection } from "./model/show.js";
import { loadShow, saveShow } from "./model/storage.js";

// 브라우저 설정에 따라 localStorage는 이름만 불러도 오류가 날 수 있다. 쓸 때 불러서 storage.js가 처리하게 한다.
const storage = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};
const saved = loadShow(storage); // 앱을 열 때 한 번만 읽는다

// 장면 데이터를 갖고 있는 곳. 모든 수정은 change() 하나를 지난다.
export function useShow() {
  const [state, setState] = useState({
    show: saved.show,
    cueId: saved.show.cues.at(-1)?.id ?? null, // 이어 그리기 좋게 마지막 줄부터
    past: [],
  });
  const [selection, setSelection] = useState({ focusId: saved.focusId, picked: [saved.focusId] }); // 무대에서 고른 사람
  const [speaker, setSpeaker] = useState("me"); // 다음 대사를 말할 사람. null이면 카운트나 음악
  const [placing, setPlacing] = useState(false); // 시작 자리를 옮기는 중인지
  const [notice, setNotice] = useState(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  // 되돌리거나 지워서 없어진 사람이 골라져 있을 수 있으니, 쓰기 전에 늘 확인한다
  const { show } = state;
  const { focusId, picked, cueId } = validSelection(show, { ...selection, cueId: state.cueId });
  const speakerExists = speaker === null || show.people.some((p) => p.id === speaker);

  // 장면이나 고른 사람이 바뀔 때마다 저장한다. 읽지 못했던 저장소에는 덮어쓰지 않는다.
  useEffect(() => {
    if (saved.problem !== "unavailable") setSaveFailed(!saveShow(storage, show, focusId));
  }, [show, focusId]);

  // 여러 명을 고른다. 보고 있던 사람이 그 안에 있으면 계속 그 사람을 본다.
  function pickMany(ids) {
    if (ids.length > 0) setSelection({ focusId: ids.includes(focusId) ? focusId : ids[0], picked: ids });
  }

  // add면(Shift+클릭) 한 명씩 더하거나 뺀다. 마지막 한 명은 빠지지 않는다.
  function pick(id, add = false) {
    if (!add) pickMany([id]);
    else pickMany(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);
  }

  return {
    show,
    cueId,
    focusId,
    picked,
    pick,
    pickMany,
    speakerId: speakerExists ? speaker : show.people[0].id,
    setSpeaker,
    change: (fn) => setState((s) => applyChange(s, fn(s))), // fn: ({ show, cueId }) => ({ show, cueId })
    selectCue: (cueId) => setState((s) => ({ ...s, cueId })),
    undo: () => setState(undoChange),
    canUndo: state.past.length > 0,
    saveProblem: saveFailed ? "unavailable" : saved.problem,
    placing,
    setPlacing,
    notice: notice?.text ?? null,
    notify: (text) => setNotice({ text }), // 같은 글이어도 3초를 새로 센다
  };
}
