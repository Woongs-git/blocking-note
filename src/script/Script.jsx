import AddLine from "./AddLine.jsx";
import IconButton from "../common/IconButton.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { EPS, membersOf } from "../model/flow/flow.js";
import { routeText } from "../model/stage/act.js";
import { isCommand } from "../model/common/keys.js";
import { NOTE_KINDS } from "../model/flow/notes.js";
import { NO_ROWS, pickRows, rowsBetween, scriptRows } from "../model/script/script.js";

// 대본 칸. 줄을 누르고 무대에 그리면 그 대사에서 움직인다
// picked: 고른 것. 누를 때마다 새 객체라서, 같은 막대를 다시 누른 것도 안다
export default function Script({ show, act, now, picked: pickedBar, pickedItem, pickedItems, onPickRow, onPickRows, onPickMove, onAdd, onAddLine, onStartErase, onErase, onHide }) {
  const rows = useMemo(() => scriptRows(act.items), [act.items]);
  const ownerOf = (item) => show.groups.find((g) => g.id === item.groupId) ?? show.people.find((p) => p.id === item.personId) ?? act.setPieces.find((p) => p.id === item.pieceId);

  function whereTo(move) {
    const route = routeText(act, move, show.stage);
    return route ? `${route.from} → ${route.to}` : "이동";
  }

  // 고른 대사가 있으면 그 줄, 없으면 "지금" 하고 있는 줄
  const started = rows.filter((r) => r.t <= now + EPS);
  const current = rows.find((r) => r.lines.some((l) => l.id === pickedItem?.id)) ?? started.at(-1);

  // Shift를 누른 채 누르면, 마지막에 그냥 누른 줄부터 그 줄까지 모두 잡는다
  const anchor = useRef(null);
  // ⌘(Ctrl)를 누른 채 누르면, 잡아 둔 줄에 그 줄만 더하거나 뺀다
  function clickRow(row, e) {
    fromHere.current = true;
    if (isCommand(e)) {
      const ids = rows.filter((r) => isHeld(r) || r.lines.includes(pickedItem)).map((r) => r.id);
      const next = pickRows(rows, { ids }, row.id, { toggle: true });
      anchor.current = row.id;
      return onPickRows(rows.filter((r) => next.ids.includes(r.id)));
    }
    if (!e.shiftKey) {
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

  // 막대 칸에서 막대를 누르면 그 줄을 한가운데로 가져온다. 여기서 누른 줄은 이미 보이니 그대로 둔다
  const fromHere = useRef(false);
  useEffect(() => {
    if (pickedBar?.kind === "item" && !fromHere.current) currentRow.current?.scrollIntoView({ block: "center" });
    fromHere.current = false;
  }, [pickedBar]);

  // ── 줄 사이에 넣기. adding: 어느 줄의 뒤인지 { after: 줄의 id(맨 위면 null), who } ──
  const [adding, setAdding] = useState(null);
  function openAdd(after, row) {
    const line = row.lines[0];
    setAdding({ after, who: line?.groupId ?? line?.personId ?? line?.kind ?? "direction" });
  }
  const addForm = adding && (
    <AddLine
      key={adding.after ?? "top"}
      show={show}
      who={adding.who}
      onWho={(who) => setAdding({ ...adding, who })}
      onAdd={(text) => setAdding({ ...adding, after: onAddLine(adding.after, adding.who, text) })}
      onClose={() => setAdding(null)}
    />
  );

  // ── 줄 지우기. 누르면 그 줄만, Shift면 거기까지 모두, ⌘(Ctrl)면 하나씩 더하고 뺀다 ──
  const [erasing, setErasing] = useState(false);
  const [picked, setPicked] = useState(NO_ROWS);
  const [withMoves, setWithMoves] = useState(true);
  const chosen = rows.filter((r) => picked.ids.includes(r.id)); // 누른 순서와 상관없이 대본 순서
  const chosenMoves = chosen.flatMap((r) => r.moves).length;
  const erasable = chosen.some((r) => r.lines.length > 0) || (withMoves && chosenMoves > 0);

  function startErasing() {
    onStartErase();
    setPicked(NO_ROWS);
    setWithMoves(true);
    setErasing(true);
  }

  function erase() {
    onErase(chosen, withMoves);
    setErasing(false);
  }

  if (erasing) {
    return (
      <section className="script" aria-label="대본 삭제">
        <header className="erasing">
          <p>{chosen.length === 0 ? "삭제할 줄 선택" : chosen.length === 1 ? "이어서: Shift+클릭, 하나씩: ⌘(Ctrl)+클릭" : `${chosen.length}줄 선택됨`}</p>
          {/* 늘 보이게 둔다. 고른 뒤에 나타나면 줄이 밀려서 누를 자리가 어긋난다 */}
          <label><input type="checkbox" checked={withMoves} onChange={(e) => setWithMoves(e.target.checked)} /> 붙어 있는 이동도 함께 삭제{chosenMoves > 0 && ` (${chosenMoves}개)`}</label>
          <div>
            <IconButton shape="checks" name="전체 고르기" text="전체 고르기" className="labeled" disabled={rows.length === 0} onClick={() => setPicked({ ids: rows.map((r) => r.id), from: rows[0].id })} />
            <IconButton shape="trash" name="고른 줄 삭제" text={chosen.length > 0 ? `${chosen.length}줄 삭제` : "삭제"} className="labeled danger" disabled={!erasable} onClick={erase} />
            <IconButton shape="close" name="그만두기" className="icon" onClick={() => setErasing(false)} />
          </div>
        </header>
        <ol>
          {rows.map((row) => (
            <li key={row.id} className={chosen.includes(row) ? "chosen" : ""}>
              <button className={row.lines.some(ownerOf) ? "words" : "words note"} aria-pressed={chosen.includes(row)} onClick={(e) => setPicked(pickRows(rows, picked, row.id, { shift: e.shiftKey, toggle: isCommand(e) }))}>
                {row.lines.map(ownerOf).filter(Boolean).map((o) => <b key={o.id} className="tinted" style={{ "--color": o.color }}>{o.name}</b>)}
                {row.lines.some(ownerOf) && <br />}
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
        {rows.length > 0 && <IconButton shape="trash" name="대본 삭제" text={<span className="wide">삭제</span>} className="labeled" onClick={startErasing} />}
        <IconButton shape="addScript" name="대본 넣기" text={<span className="wide">대본 넣기</span>} className="labeled" onClick={onAdd} />
        <IconButton shape="hidePanel" name="대본 숨기기" className="icon" onClick={onHide} />
      </header>
      {rows.length === 0 && <p className="empty">‘대본 넣기’로 대사 추가. 줄 선택 후 무대에 길을 그리면 그 대사에 이동 추가</p>}
      <ol>
        {rows.map((row, i) => {
          const owners = row.lines.map(ownerOf).filter(Boolean);
          return (
            <li key={row.id} ref={row === current ? currentRow : null} className={[row === current && "current", isHeld(row) && "held"].filter(Boolean).join(" ")}>
              {i === 0 && (adding?.after === null ? addForm : <button className="add-here top" aria-label="맨 위에 줄 추가" onClick={() => openAdd(null, row)}>+ 위에 추가</button>)}
              {row.lines.length > 0 && (
                <button className={owners.length ? "words" : "words note"} aria-current={row === current} onClick={(e) => clickRow(row, e)}>
                  {owners.map((o) => <b key={o.id} className="tinted" style={{ "--color": o.color }}>{o.name}</b>)}
                  {owners.length > 0 && <br />}
                  {row.lines[0].kind === "cue" && <small className="cue">{NOTE_KINDS.cue}</small>}
                  {row.lines[0].text}
                </button>
              )}
              {row.moves.length > 0 && (
                <div className="moves">
                  {row.moves.map((move) => (
                    <button key={move.id} aria-pressed={move === pickedItem || pickedItems.includes(move)} className="tinted" style={{ "--color": ownerOf(move)?.color }} onClick={() => { fromHere.current = true; onPickMove(move); }}>
                      <b>{ownerOf(move)?.name ?? `${membersOf(move).length}명`}</b> {whereTo(move)}{move.memo && `: ${move.memo}`}
                    </button>
                  ))}
                </div>
              )}
              {adding?.after === row.id ? addForm : <button className="add-here" aria-label={`${row.lines[0]?.text ?? "이동"} 아래에 줄 추가`} onClick={() => openAdd(row.id, row)}>+ 아래에 추가</button>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
