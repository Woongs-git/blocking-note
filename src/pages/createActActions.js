import { PLACE_GUIDE } from "../common/keys.js";
import { newId } from "../common/newId.js";
import { addAct, moveAct, removeAct, startFromBefore } from "../model/show/show.js";

// 장에 하는 일들: 넘겨 보기, 더하기, 앞 장에서 잇기, 순서 바꾸기, 지우기
// fitTo: 막대들이 다 보이게 막대 길이를 맞춘다
export function createActActions({ show, actIndex, goToAct: open, select, setPicked, change, say }, { changeShow, settle, fitTo }) {
  function goToAct(index) {
    settle();
    open(index);
    fitTo(show.acts[index].items);
    say("");
  }

  function newAct() {
    settle();
    const id = newId();
    change((s) => ({ show: addAct(s.show, id), actIndex: s.show.acts.length, now: 0 }));
    fitTo([]);
    select([]);
    say(`${show.acts.length + 1}장 추가함. ${PLACE_GUIDE}`);
  }

  function joinAct() {
    settle();
    changeShow(startFromBefore);
    say(`${actIndex}장이 끝난 자리에서 시작함. 되돌리기 가능`);
  }

  // 보고 있던 장은 자리가 바뀌어도 계속 보인다
  function reorderAct(from, to) {
    settle();
    change((s) => {
      const moved = moveAct(s.show, from, to);
      return { show: moved, actIndex: moved.acts.indexOf(s.show.acts[s.actIndex]) };
    });
    say(`${from + 1}장을 ${to + 1}장으로 옮김. 되돌리기 가능`);
  }

  function deleteAct() {
    settle();
    change((s) => ({ show: removeAct(s.show, actIndex), actIndex: Math.max(0, actIndex - 1), now: 0 }));
    select([]);
    setPicked(null);
    say(`${actIndex + 1}장 삭제함. 되돌리기 가능`);
  }

  return { goToAct, newAct, joinAct, reorderAct, deleteAct };
}
