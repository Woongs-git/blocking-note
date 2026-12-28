import { newId } from "../common/newId.js";
import { EPS, isLineStart, movesAtLine } from "../model/flow/flow.js";
import { mixed } from "../model/music/songs.js";
import { addSetPiece, placePiece, removeSetPiece, reshapePiece } from "../model/show/show.js";
import { positionAt } from "../model/stage/act.js";
import { finishPath, keepEnd, moveLength, paceOf, pathFrom } from "../model/stage/path.js";
import { snapPoint } from "../model/stage/piece.js";

const { insertAtLine, insertItems, replaceItems } = mixed;

const PIECE_NAMES = { box: "네모", round: "원", free: "모양" };
const DRAW_GUIDE = {
  box: "끌기: 네모 그리기 / 누르기: 가로 2m, 깊이 1m로 놓기",
  round: "끌기: 원 그리기 / 누르기: 지름 2m로 놓기",
  free: "끌기: 자유롭게 그리기 / 누르기: 꼭짓점 추가 (처음 점을 다시 누르면 완성)",
};

// 대도구에 하는 일들: 그리기, 고르기, 복사, 자리와 모양 바꾸기, 이동 길 그리기, 지우기
// movingPiece: "이동"을 켠 대도구의 id. snap: 0.5미터에 맞출지
export function createPieceActions({ show, act, now, pickedItem, pickedPiece, select, setPicked, change, say }, { changeItems, changeShow, settle, closeForm, snap, movingPiece, setMovingPiece, setDrawing, setFreshPiece }) {
  const { stage } = show;

  function startDrawing(shape) {
    settle();
    setPicked(null);
    select([]);
    setDrawing(shape);
    say(DRAW_GUIDE[shape]);
  }

  function pickPiece(piece) {
    closeForm();
    if (movingPiece !== piece.id) setMovingPiece(null);
    select([]);
    setFreshPiece(null);
    setPicked({ kind: "piece", id: piece.id });
    say(`${piece.name} 선택됨. 끌기: 이동 / 귀퉁이: 크기 / 동그라미: 방향 / Shift+배역 누르기: 함께 선택`);
  }

  // piece: 자리, 모양, 크기, 이름. 새 이름표(id)를 달아 놓는다
  function putPiece(piece) {
    const id = newId();
    changeShow((s, i) => addSetPiece(s, i, { ...piece, id }));
    setDrawing(null);
    pickPiece({ ...piece, id });
    return id;
  }

  function copyPiece() {
    const { x, y } = positionAt(act, pickedPiece.id, now, stage);
    putPiece({ ...pickedPiece, x: x + 0.5, y: y - 0.5 });
  }

  function drawPiece(piece) {
    setFreshPiece(putPiece({ name: PIECE_NAMES[piece.shape], ...piece }));
    say("대도구 추가함. 이름 입력 후 Enter");
  }

  // 끌어서 바꾼 대도구. piece는 끌기 전에 보이던 자리의 것이고, reshaped면 손잡이로 크기나 방향을 바꾼 것이다
  function changePiece(piece, changes, reshaped) {
    if (reshaped) {
      const by = { x: (changes.x ?? piece.x) - piece.x, y: (changes.y ?? piece.y) - piece.y };
      changeShow((s, i) => reshapePiece(s, i, piece.id, changes, by));
    } else change((s) => placePiece(s.show, s.actIndex, piece.id, changes, s.now));
    pickPiece(piece);
    if (!reshaped && act.items.some((i) => i.pieceId === piece.id && i.t < now - EPS)) say(`${piece.name}: 도착 자리 옮김. 처음 자리는 맨 앞에서 이동`);
  }

  function toggleMoving() {
    const on = movingPiece !== pickedPiece.id;
    setMovingPiece(on ? pickedPiece.id : null);
    say(on ? `${pickedPiece.name} 이동 켜짐. 끌기: 길 그리기 / 갈 곳 누르기: 직선 이동` : `${pickedPiece.name} 이동 꺼짐. 끌기: 자리 이동`);
  }

  // 대도구가 "지금"부터 움직이는 길. offsets: 잡은 곳에서 얼마나 움직였는지 차례로 적은 것
  function pushPiece(piece, offsets) {
    const drawn = finishPath(offsets);
    if (!drawn) return;
    const walked = keepEnd(drawn, snapPoint(drawn.at(-1), snap), drawn.at(-1)); // "0.5m 맞춤"이면 도착 자리도 맞춘다
    closeForm();
    const path = pathFrom(positionAt(act, piece.id, now, stage), walked);
    const redrawn = pickedItem?.pieceId === piece.id ? pickedItem : null; // 막대를 골랐으면 그 길을 다시 그린다
    const d = moveLength(path, paceOf(redrawn));
    const fresh = { id: newId(), type: "move", pieceId: piece.id, memo: "", d, path };

    if (isLineStart(act.items, now)) {
      // 대사가 시작하는 때면 배역의 길처럼 그 대사에 붙인다. 대사의 때는 밀리지 않는다
      const { old, at } = movesAtLine(act.items, [piece.id], now);
      const item = { ...fresh, id: old[0]?.id ?? fresh.id, memo: old[0]?.memo ?? "", d: moveLength(path, paceOf(old[0])) };
      changeItems((items) => ({ items: insertAtLine(items, old, [item], at), now: at }));
      setPicked({ kind: "item", id: item.id });
      return say(`${piece.name}: ${at > now ? "앞 이동이 끝난 뒤 출발" : "이 대사에서 이동. 함께 이동할 인물은 이어서 그리기"}`);
    }
    if (redrawn) changeItems((items) => replaceItems(items, [{ ...redrawn, path, d }]));
    else changeItems((items) => insertItems(items, [fresh], now));
    setMovingPiece(piece.id);
    setPicked({ kind: "piece", id: piece.id });
    say(`${piece.name}: ${redrawn ? "길 다시 그림" : "길 추가함. 동시 이동: 새 막대 선택 후 인물 그리기"}`);
  }

  function removePiece() {
    changeShow((s, i) => removeSetPiece(s, i, pickedPiece.id));
    setPicked(null);
    say(`${pickedPiece.name}: 대도구와 이동 삭제함. 되돌리기 가능`);
  }

  return { startDrawing, pickPiece, copyPiece, drawPiece, changePiece, toggleMoving, pushPiece, removePiece };
}
