import { KEYS } from "../common/keys.js";
import { newId } from "../common/newId.js";
import { lineLength, membersOf, talkTime, totalOf } from "../model/flow/flow.js";
import { groupOwner, NOTE_KINDS, noteOwner } from "../model/flow/notes.js";
import { mixed } from "../model/music/songs.js";
import { copiedLines, insertAfter, insertScript, pasteLines, removeRows } from "../model/script/script.js";

const { insertItems, removeItem, replaceItems } = mixed;

// 대본과 대사에 하는 일들: 대본 넣기, 줄 넣기와 지우기, 복사와 붙여넣기, 적기와 고치기
// draft: 적다 만 글. writing: 아무도 고르지 않고 적는 글의 종류. drawn: 방금 그린 길. copied: 복사해 둔 글 막대들. editingLines: 고치는 중인 대사
export function createLineActions({ show, act, actIndex, now, selected, group, select, setPicked, pickedItem, pickedItems, change, say }, { changeItems, settle, draft, writing, stepping, drawn, copied, editingLines }) {
  function addScript(rows, owners) {
    draft.script.current = null;
    settle();
    setPicked(null);
    select([]);
    change((s) => ({
      show: insertScript(s.show, s.actIndex, rows, owners, newId),
      now: totalOf(s.show.acts[s.actIndex].items), // 넣은 대본의 첫 줄
    }));
    say("대본 추가함. 줄 선택 후 길 그리기: 그 대사에서 이동");
  }

  function eraseRows(rows, withMoves) {
    settle();
    setPicked(null);
    changeItems((items) => ({ items: removeRows(items, rows, withMoves, removeItem), now: rows[0].t }));
    say(`대본 ${rows.length}줄 삭제함. 되돌리기 가능`);
  }

  const newLine = (owner, text) => ({ id: newId(), type: "line", ...owner, d: owner.kind ? Math.min(5, lineLength(text)) : lineLength(text), text });

  // 대본의 줄 사이에 넣는다. after: 앞줄의 id. 맨 위면 null. 새 줄의 id를 돌려준다
  function addLineAfter(after, who, text) {
    settle();
    const byGroup = show.groups.find((g) => g.id === who);
    const owner = byGroup ? groupOwner(byGroup) : who in NOTE_KINDS ? noteOwner(who) : { personId: who };
    const added = newLine(owner, text);
    changeItems((items) => {
      const result = insertAfter(items, after, [added]);
      return { items: result, now: result.find((i) => i.id === added.id).t };
    });
    setPicked(null);
    select([]);
    say("줄 추가함. 이어서 입력 가능 / Esc: 그만두기");
    return added.id;
  }

  // ── 복사와 붙여넣기. 글만 한다 ──
  function copyLines() {
    const lines = copiedLines(pickedItems.length > 0 ? pickedItems : editingLines);
    if (lines.length === 0) return false;
    copied.current = lines;
    say(`${lines.length > 1 ? `${lines.length}개 ` : ""}복사함. 붙일 막대나 시간 선택 후 ${KEYS.paste}`);
    return true;
  }

  // 글 막대를 골랐으면 그 줄 바로 뒤에, 아니면 "지금"에 붙인다. 붙인 것을 골라 둬서 이어서 끌거나 또 붙일 수 있다
  function pasteCopied() {
    if (copied.current.length === 0) return false;
    settle();
    const last = copiedLines(pickedItems.length > 0 ? pickedItems : [pickedItem].filter(Boolean)).at(-1);
    const pasted = pasteLines(show, actIndex, copied.current, last ? { after: last.id } : { at: now }, newId);
    if (!pasted) {
      say("붙일 수 없음. 복사한 대사의 배역이 삭제됨");
      return true;
    }
    const fresh = pasted.items.filter((i) => pasted.ids.includes(i.id));
    const together = fresh.every((i) => i.t === fresh[0].t); // 한 줄
    changeItems(() => ({ items: pasted.items, now: Math.min(...fresh.map((i) => i.t)) }));
    setPicked(together ? { kind: "item", id: fresh[0].id } : { kind: "items", ids: pasted.ids });
    select(together ? fresh.flatMap(membersOf) : [], fresh[0].groupId);
    say("붙여넣음. 끌기: 이동 / 되돌리기 가능");
    return true;
  }

  // 대사의 길이는 글자 수를 따라간다. 지문과 음향·조명은 정해 둔 길이를 지킨다
  const rewrite = (line, text) => ({ ...line, text, d: membersOf(line).length > 0 ? lineLength(text) : line.d });

  function submitLine(text) {
    settle();
    if (editingLines.length > 0) {
      changeItems((items) => replaceItems(items, editingLines.map((line) => rewrite(line, text))));
      say("수정함");
    } else {
      const owners = group ? [groupOwner(group)] : selected.length ? selected.map((personId) => ({ personId })) : [noteOwner(writing)];
      const added = owners.map((owner) => newLine(owner, text));
      const start = drawn.current?.show === show && !stepping ? talkTime(drawn.current.before, act.items, selected, now) : now;
      changeItems((items) => insertItems(items, added, start));
      if (start < now) say("걸으면서 말하는 대사 추가함. 걸은 뒤에 말하기: 막대를 뒤로 끌기");
      else say(selected.length > 1 ? "함께 말하는 대사 추가함" : "추가함. 동시에 말하기, 이동: 막대 선택 후 다른 인물 선택");
    }
    setPicked(null);
  }

  // 대사를 고치다가 다른 곳을 누르면 글만 저장한다. 고른 막대와 "지금"은 그대로라서, 이어서 길을 그릴 수 있다
  function saveLine(text) {
    const ids = editingLines.map((line) => line.id);
    changeItems((items) => ({
      items: replaceItems(items, items.filter((i) => ids.includes(i.id)).map((line) => rewrite(line, text))).items,
      now,
    }));
    say("수정함");
  }

  return { addScript, eraseRows, addLineAfter, copyLines, pasteCopied, submitLine, saveLine };
}
