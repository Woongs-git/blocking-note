import { newId } from "../common/newId.js";
import { positionAt } from "../model/stage/act.js";
import { isLineStart, movesAtLine, moversOf, redrawTargets, reuseOld } from "../model/flow/flow.js";
import { finishPath, keepEnd, moveLength, paceOf, pathFrom } from "../model/stage/path.js";
import { groupOf, sameMembers } from "../model/show/show.js";
import { mixed } from "../model/music/songs.js";

const { insertAtLine, insertItems, replaceItems } = mixed;

// 무대에 그린 길을 이동 막대로 만든다. stepping: 대사로 넘겨 와 있는지
export function createDraw({ show, act, now, group, pickedItem, select, setPicked, say }, { changeItems, stepping, closeForm, namesOf, piecesText }) {
  const { stage } = show;
  const picksNew = pickedItem?.type === "move"; // 이동을 고른 채 그렸으면 새 길로 바꿔 고른다. 안 그러면 Delete와 빠르기가 앞 사람의 이동에 먹힌다

  // offsets: 잡은 곳에서 얼마나 움직였는지 차례로 적은 것. pieceIds는 함께 움직이는 대도구들
  function draw(movers, offsets, pieceIds = []) {
    const path = finishPath(offsets);
    if (!path) return; // 거의 안 움직였으면 아무 일도 없다
    closeForm();
    if (pieceIds.length > 0) return drawTogether(movers, pieceIds, path);
    const d = moveLength(path);
    const asGroup = groupOf(show, movers, group?.id);
    // 대사를 골랐거나, 대사와 함께 시작한 이동을 골랐으면 그 대사에 붙여 그린다
    const lineTime = pickedItem?.t ?? (stepping ? now : null); // 대사로 넘겨 온 것도 그 대사를 고른 것과 같다
    if (lineTime !== null && isLineStart(act.items, lineTime)) {
      return drawAtLine(movers, path, asGroup);
    }
    const redrawsGroup = pickedItem?.groupId && pickedItem.type === "move" && sameMembers(pickedItem.memberIds, movers);

    if (redrawsGroup) {
      changeItems((items) => replaceItems(items, [{ ...pickedItem, path, d: moveLength(path, paceOf(pickedItem)) }]));
      say("함께 가는 길 다시 그림");
    } else if (asGroup) {
      const item = { id: newId(), type: "move", groupId: asGroup.id, memberIds: asGroup.memberIds, d, memo: "", path };
      changeItems((items) => insertItems(items, [fitGroupMove(item, insertItems(items, [item], now).items, movers.at(-1))], now));
      say(`${asGroup.name}: 대형을 유지하며 이동`);
    } else {
      const old = redrawTargets(act.items, movers, pickedItem?.id);
      if (old) {
        changeItems((items) => replaceItems(items, old.map((i) => ({ ...i, path: pathOfMover(i.personId, path), d: moveLength(path, paceOf(i)) }))));
        say(`${namesOf(movers)}: 길 다시 그림`);
      } else {
        const added = movers.map((id) => ({ id: newId(), type: "move", personId: id, d, memo: "", path: pathOfMover(id, path) }));
        changeItems((items) => insertItems(items, added, now));
        say(`${namesOf(movers)}: 길 추가함. 동시 이동: 새 막대 선택 후 다른 인물 그리기`);
      }
    }
    setPicked(null);
    select(movers, asGroup?.id);
  }

  // 배역과 대도구가 같은 때에 출발해 서로의 간격 그대로 움직인다. 막대는 각자(그룹은 하나) 생긴다
  function drawTogether(movers, pieceIds, path) {
    const all = [...movers, ...pieceIds];
    const asGroup = groupOf(show, movers, group?.id);
    const lineTime = pickedItem?.t ?? (stepping ? now : null);
    const { old, at } = movesAtLine(act.items, all, lineTime ?? now);
    const base = { type: "move", d: moveLength(path, paceOf(old[0])), memo: "" };
    const alone = (id, owner) => ({ ...base, ...owner, id: newId(), path: pathOfMover(id, path) });
    const added = [
      ...(asGroup ? [{ ...base, id: newId(), groupId: asGroup.id, memberIds: asGroup.memberIds, path }] : movers.map((id) => alone(id, { personId: id }))),
      ...pieceIds.map((id) => alone(id, { pieceId: id })),
    ];
    // 그룹의 길은 "움직인 만큼"이라, 출발이 늦춰져 자리가 달라지면 길을 맞춘다. 막대의 길이는 모두 같게 둔다
    const fit = (list, placed) => list.map((i) => (i.groupId ? { ...fitGroupMove(i, placed, movers.at(-1)), d: base.d } : i));
    const name = `${asGroup?.name ?? namesOf(movers)}, ${piecesText(pieceIds)}`;

    const onLine = lineTime !== null && isLineStart(act.items, lineTime);
    const redraws = pickedItem && all.every((id) => old.some((i) => moversOf(i).includes(id))); // 고른 막대와 함께 출발하던 길을 모두 다시 그린다
    if (onLine || redraws) {
      const items = reuseOld(added, old);
      const result = insertAtLine(act.items, old, fit(items, insertAtLine(act.items, old, items, at)), at);
      changeItems(() => ({ items: result, now: onLine ? at : at + base.d }));
      if (!onLine) setPicked(null);
      else if (at > now || picksNew) setPicked({ kind: "item", id: items[0].id });
      say(`${name}: ${redraws ? "함께 가는 길 다시 그림" : at > now ? "앞 이동이 끝난 뒤 함께 출발" : "이 대사에서 함께 이동"}`);
    } else {
      changeItems((items) => insertItems(items, fit(added, insertItems(items, added, now).items), now));
      setPicked(null);
      say(`${name}: 함께 이동`);
    }
    select(movers, asGroup?.id, pieceIds);
  }

  const pathOfMover = (id, offsets) => pathFrom(positionAt(act, id, now, stage), offsets);

  // 앞의 이동이 끝난 뒤에 출발하게 되면 출발 자리가 달라진다. 그래도 누른 곳에 도착하게 길을 맞춘다
  function fitGroupMove(item, placed, lead) {
    const { t } = placed.find((i) => i.id === item.id);
    const path = keepEnd(item.path, positionAt(act, lead, now, stage), positionAt({ ...act, items: placed }, lead, t, stage));
    return { ...item, path, d: moveLength(path, paceOf(item)) };
  }

  // 대사에 붙은 길. 대사의 때는 바꾸지 않고, "지금"도 그 대사에 둔다. 이어서 다른 사람을 그리면 같은 대사에서 움직인다
  function drawAtLine(movers, path, nowGroup) {
    const { old, at } = movesAtLine(act.items, movers, now);
    // 그룹의 구성원을 바꾼 뒤에도, 옛 구성원이 함께 가던 길은 함께 가는 길로 다시 그린다
    const before = old.find((i) => i.groupId && sameMembers(i.memberIds, movers));
    const asGroup = nowGroup ?? (before && { ...show.groups.find((g) => g.id === before.groupId), memberIds: before.memberIds });
    // 이미 있던 길이면 이름표(id)와 메모, 빠르기는 그대로 둔다
    const itemFor = (who, before) => ({ type: "move", d: moveLength(path, paceOf(before)), id: before?.id ?? newId(), memo: before?.memo ?? "", pace: before?.pace, ...who });

    let added;
    if (asGroup) {
      const item = itemFor({ groupId: asGroup.id, memberIds: asGroup.memberIds, path }, old.find((i) => i.groupId));
      added = [fitGroupMove(item, insertAtLine(act.items, old, [item], at), movers.at(-1))];
    } else {
      added = movers.map((id) => itemFor({ personId: id, path: pathOfMover(id, path) }, old.find((i) => i.personId === id)));
    }
    const items = insertAtLine(act.items, old, added, at);
    changeItems(() => ({ items, now: at }));

    const name = asGroup?.name ?? namesOf(movers);
    if (at > now || picksNew) setPicked({ kind: "item", id: added[0].id }); // 이어서 또 그리면 이 길을 다시 그린다
    if (at > now) {
      say(`${name}: 앞 이동이 끝난 뒤 출발`);
    } else if (old.length > 0) say(`${name}: 길 다시 그림`);
    else say(`${name}: 이 대사에서 이동. 함께 이동할 인물은 이어서 그리기`);
    select(movers, asGroup?.id);
  }

  return draw;
}
