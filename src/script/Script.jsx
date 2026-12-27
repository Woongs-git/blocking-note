import IconButton from "../common/IconButton.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { EPS, membersOf, moversOf } from "../model/flow.js";
import { pathOf } from "../model/act.js";
import { NOTE_KINDS } from "../model/notes.js";
import { rowsBetween, scriptRows } from "../model/script.js";
import { positionLabel } from "../model/stage.js";

// 대본 칸. 줄을 누르고 무대에 그리면 그 대사에서 움직인다
export default function Script({ show, act, now, pickedItem, pickedItems, onPickRow, onPickRows, onPickMove, onAdd, onStartErase, onErase, onHide }) {
  const rows = useMemo(() => scriptRows(act.items), [act.items]);
  const ownerOf = (item) => show.groups.find((g) => g.id === item.groupId) ?? show.people.find((p) => p.id === item.personId) ?? act.setPieces.find((p) => p.id === item.pieceId);

  // 어디서 어디로 가는지. 그룹은 사람마다 자리가 달라서 적지 않는다
  function whereTo(move) {
    if (move.memberIds) return "이동";
    const path = pathOf(act, move, moversOf(move)[0], show.stage);
    return `${positionLabel(path[0], show.stage)} → ${positionLabel(path.at(-1), show.stage)}`;
  }

  // 고른 대사가 있으면 그 줄, 없으면 "지금" 하고 있는 줄
  const started = rows.filter((r) => r.t <= now + EPS);
  const current = rows.find((r) => r.lines.some((l) => l.id === pickedItem?.id)) ?? started.at(-1);

  // Shift를 누른 채 누르면, 마지막에 그냥 누른 줄부터 그 줄까지 모두 잡는다
  const anchor = useRef(null);
  function clickRow(row, shift) {
    if (!shift) {
      anchor.current = row.id;
      return onPickRow(row);
    }
    const from = pickedItem ? current : rows.find((r) => r.id === anchor.current) ?? current ?? row;
    anchor.current = from.id;
    onPickRows(rowsBetween(rows, from.id, row.id));
  }
  const isHeld = (row) => row.lines.some((l) => pickedItems.includes(l));

  // 줄이 바뀌거나 이동이 붙을 때만 그 줄이 보이게 스크롤한다
  const currentRow = useRef(null);
  useEffect(() => {
    currentRow.current?.scrollIntoView({ block: "nearest" });
  }, [current?.id, current?.moves.length]);

  // ── 여러 줄 지우기. 첫 줄과 끝 줄을 누르면 그 사이가 모두 골라진다 ──
  const [erasing, setErasing] = useState(false);
  const [range, setRange] = useState(null); // [처음 누른 줄, 나중에 누른 줄]의 id
  const [withMoves, setWithMoves] = useState(true);
  const chosen = range ? rowsBetween(rows, ...range) : [];
  const chosenMoves = chosen.flatMap((r) => r.moves).length;
  const erasable = chosen.some((r) => r.lines.length > 0) || (withMoves && chosenMoves > 0);

  function startErasing() {
    onStartErase();
    setRange(null);
    setWithMoves(true);
    setErasing(true);
  }

  // 한 줄만 골라져 있으면 거기까지 늘리고, 아니면 새로 고른다
  const chooseRow = (id) => setRange(chosen.length === 1 ? [range[0], id] : [id, id]);

  function erase() {
    onErase(chosen, withMoves);
    setErasing(false);
  }

  if (erasing) {
    return (
      <section className="script" aria-label="대본 지우기">
        <header className="erasing">
          <p>{chosen.length === 0 ? "지울 첫 줄을 누르세요" : chosen.length === 1 ? "끝 줄도 누르면 그 사이가 모두 골라져요" : `${chosen.length}줄을 골랐어요`}</p>
          {/* 늘 보이게 둔다. 고른 뒤에 나타나면 줄이 밀려서 누를 자리가 어긋난다 */}
          <label><input type="checkbox" checked={withMoves} onChange={(e) => setWithMoves(e.target.checked)} /> 붙어 있는 이동도 함께 지우기{chosenMoves > 0 && ` (${chosenMoves}개)`}</label>
          <div>
            <button disabled={rows.length === 0} onClick={() => setRange([rows[0].id, rows.at(-1).id])}>전체 고르기</button>
            <button className="danger" disabled={!erasable} onClick={erase}>{chosen.length > 0 ? `${chosen.length}줄 지우기` : "지우기"}</button>
            <button onClick={() => setErasing(false)}>그만두기</button>
          </div>
        </header>
        <ol>
          {rows.map((row) => (
            <li key={row.id} className={chosen.includes(row) ? "chosen" : ""}>
              <button className={row.lines.some(ownerOf) ? "words" : "words note"} aria-pressed={chosen.includes(row)} onClick={() => chooseRow(row.id)}>
                {row.lines.map(ownerOf).filter(Boolean).map((o) => <b key={o.id} className="tinted" style={{ "--color": o.color }}>{o.name}</b>)}
                {row.lines[0]?.text}
                {row.moves.length > 0 && <small> → 이동 {row.moves.length}개</small>}
              </button>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <section className="script" aria-label="대본">
      <header>
        <h2>대본</h2>
        <span className="space" />
        {rows.length > 0 && <button onClick={startErasing}>지우기</button>}
        <button aria-label="대본 넣기" title="대본 넣기" onClick={onAdd}>+<span className="wide"> 대본 넣기</span></button>
        <IconButton shape="hidePanel" name="대본 숨기기" className="icon" onClick={onHide} />
      </header>
      {rows.length === 0 && <p className="empty">대본의 글자를 복사해서 넣으면 대사가 여기에 나와요. 줄을 누르고 무대에 길을 그리면, 그 대사에서 움직여요.</p>}
      <ol>
        {rows.map((row) => {
          const owners = row.lines.map(ownerOf).filter(Boolean);
          return (
            <li key={row.id} ref={row === current ? currentRow : null} className={[row === current && "current", isHeld(row) && "held"].filter(Boolean).join(" ")}>
              {row.lines.length > 0 && (
                <button className={owners.length ? "words" : "words note"} aria-current={row === current} onClick={(e) => clickRow(row, e.shiftKey)}>
                  {owners.map((o) => <b key={o.id} className="tinted" style={{ "--color": o.color }}>{o.name}</b>)}
                  {row.lines[0].kind === "cue" && <small className="cue">{NOTE_KINDS.cue}</small>}
                  {row.lines[0].text}
                </button>
              )}
              {row.moves.length > 0 && (
                <div className="moves">
                  {row.moves.map((move) => (
                    <button key={move.id} aria-pressed={move === pickedItem || pickedItems.includes(move)} className="tinted" style={{ "--color": ownerOf(move)?.color }} onClick={() => onPickMove(move)}>
                      <b>{ownerOf(move)?.name ?? `${membersOf(move).length}명`}</b> {whereTo(move)}{move.memo && `: ${move.memo}`}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
