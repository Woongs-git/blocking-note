import { KEYS } from "../common/keys.js";
import { EPS, membersOf, moveItems } from "../model/flow/flow.js";
import { moveNote } from "../model/flow/notes.js";
import { mixed } from "../model/music/songs.js";
import { pathOf } from "../model/stage/act.js";
import { isBehind, moveLength, PACES } from "../model/stage/path.js";
import { positionLabel } from "../model/stage/stage.js";

const { moveItem, removeItem, resizeItem } = mixed;
const MANY_ROWS = `Shift, ${KEYS.command}+클릭: 여러 줄 선택`;

// 막대에 하는 일들: 고르기, 옮기기, 길이와 빠르기 바꾸기, 지우기
// editingLines: 고른 대사. 다 같이 하는 같은 말이면 여러 개다. pickedMoves: 고른 이동들
export function createBarActions({ show, act, now, picked, setPicked, pickedItem, pickedItems, select, goToItem, say }, { changeItems, settle, editingLines, pickedMoves }) {
  const { stage } = show;

  function describe(item) {
    if (item.pieceId) {
      const path = pathOf(act, item, item.pieceId, stage);
      return `${act.setPieces.find((p) => p.id === item.pieceId).name}: ${positionLabel(path[0], stage)} → ${positionLabel(path.at(-1), stage)}. 대도구 끌기: 길 다시 그리기`;
    }
    if (item.groupId) return `${show.groups.find((g) => g.id === item.groupId).name}: ${item.memberIds.length}명이 함께 이동`;
    const path = pathOf(act, item, item.personId, stage);
    const [from, to] = [path[0], path.at(-1)].map((p) => positionLabel(p, stage));
    return `${show.people.find((p) => p.id === item.personId).name}: ${isBehind(path, stage) && !from.startsWith("무대 뒤") && !to.startsWith("무대 뒤") ? "무대 뒤로 " : ""}${from} → ${to}`;
  }

  // 막대와 그 막대의 주인을 함께 골라 둔다
  function holdItem(item, owner = item) {
    setPicked({ kind: "item", id: item.id });
    select(membersOf(owner), owner.groupId);
  }

  function pickItem(item) {
    settle();
    holdItem(item);
    goToItem(item.id);
    say(item.type === "move" ? `${describe(item)}${item.pieceId ? "" : " / 인물 끌기: 길 다시 그리기"} / Delete: 삭제` : "글 수정 가능 / 다른 인물 선택: 동시에 말하기, 이동 / Delete: 삭제");
  }

  // 여러 막대를 함께 잡는다. 함께 끌거나 Shift+←, →로 옮기고, Delete로 지운다
  function pickItems(ids) {
    settle();
    if (ids.length === 1) return pickItem(act.items.find((i) => i.id === ids[0]));
    setPicked(ids.length > 0 ? { kind: "items", ids } : null);
    select([]);
    say(ids.length > 0 ? `막대 ${ids.length}개 선택됨. 끌기, Shift+←, →: 함께 이동 / Delete: 삭제` : "");
  }

  // 함께 하는 대사면 그 줄의 사람을 모두 고른다
  function pickRow(row) {
    pickItem(row.lines[0]);
    if (row.lines.length > 1) select(row.lines.flatMap(membersOf));
    const speaks = membersOf(row.lines[0]).length > 0;
    say(speaks ? `인물 끌기 / 갈 곳 누르기: 이 대사에서 이동 / ${MANY_ROWS}` : `인물 끌기: 여기서 이동 / ${MANY_ROWS}`);
  }

  function dropItem(item, t) {
    settle();
    changeItems((items) => moveItem(items, item.id, t));
    holdItem(item);
    say(t > item.t ? "막대 옮김. 앞의 빈 구간은 정지" : "막대 옮김");
  }

  // 함께 잡은 막대들을 옮긴다. 옮긴 뒤에도 잡고 있어서 이어서 옮길 수 있다
  function dropItems(by) {
    settle();
    changeItems((items) => moveItems(items, picked.ids, by));
    say(`막대 ${pickedItems.length}개 옮김`);
  }

  // 고른 막대를 자판으로 조금 옮긴다. 바로 앞에 같은 사람의 막대가 있으면 더 앞으로 못 간다
  function nudgeItem(by) {
    if (pickedItems.length > 0) {
      const first = Math.min(...pickedItems.map((i) => i.t));
      if (Math.abs(moveItems(act.items, picked.ids, by).now - first) < EPS) return say("앞이 막혀 옮길 수 없음");
      return dropItems(by);
    }
    // 여럿이 함께 하는 대사를 모두 골랐으면 모두 옮긴다. 고치기와 삭제도 그렇다
    if (editingLines.length > 1) {
      const ids = editingLines.map((line) => line.id);
      if (Math.abs(moveItems(act.items, ids, by).now - pickedItem.t) < EPS) return say("앞이 막혀 옮길 수 없음");
      settle();
      changeItems((items) => moveItems(items, ids, by));
      return say("함께 하는 대사 옮김");
    }
    const t = moveItems(act.items, [pickedItem.id], by).now; // 앞의 막대에 닿는 곳까지만
    if (Math.abs(moveItem(act.items, pickedItem.id, t).now - pickedItem.t) < EPS) return say("앞이 막혀 옮길 수 없음. 순서 변경: 막대를 끌어 앞 막대 넘기기");
    dropItem(pickedItem, t);
  }

  function stretchItem(item, d) {
    settle();
    changeItems((items) => ({ items: resizeItem(items, item.id, d), now: item.t }));
    holdItem(item);
    if (item.type === "move") say(d < item.d ? "이동 빨라짐" : "이동 느려짐");
    else say(d < item.d ? "길이 줄임" : "길이 늘림");
  }

  // 고른 이동의 빠르기를 바꾼다. 길은 그대로이고 막대의 길이만 달라진다
  function changePace(pace) {
    settle();
    changeItems((items) => ({
      items: pickedMoves
        .reduce((rest, move) => resizeItem(rest, move.id, moveLength(move.path, pace)), items)
        .map((i) => (pickedMoves.some((move) => move.id === i.id) ? { ...i, pace } : i)),
      now: pickedItem?.t ?? now,
    }));
    if (pickedItem) holdItem(pickedItem);
    say(`빠르기: ${PACES[pace].name}`);
  }

  // 글 막대를 다른 줄에 놓았다. place: 그 줄 { name, owner }
  function dropLine(item, { name, owner }, t) {
    settle();
    changeItems((items) => moveNote(items, item.id, owner, mixed, t));
    holdItem(item, owner);
    say(`옮김: ${name}`);
  }

  function deletePicked() {
    settle();
    const gone = pickedItems.length > 0 ? pickedItems : editingLines.length > 0 ? editingLines : [pickedItem];
    changeItems((items) => {
      const left = gone.reduce((rest, item) => removeItem(rest, item.id), items);
      return { items: left, now };
    });
    say(`막대${pickedItems.length > 0 ? ` ${pickedItems.length}개` : ""} 삭제함. 되돌리기 가능`);
    setPicked(null);
  }

  return { pickItem, pickItems, pickRow, dropItem, dropItems, nudgeItem, stretchItem, changePace, dropLine, deletePicked };
}
