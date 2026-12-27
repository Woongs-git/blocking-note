import { useEffect, useLayoutEffect, useRef, useState } from "react";
import IconButton from "../common/IconButton.jsx";
import BarTip from "./BarTip.jsx";
import SongBar, { MarkInput } from "./SongBar.jsx";
import { listenWheel } from "../common/wheel.js";
import { endOf, membersOf, moversOf, snapTime } from "../model/flow.js";
import { PIECE_COLOR } from "../stage/Piece.jsx";
import { NOTE_KINDS, isNote, placesFor } from "../model/notes.js";
import { isInView, leftFor, speechAt, topFor } from "../model/follow.js";
import { clockText, secondsAt, tickStep, ticksOf, timeAtSecond } from "../model/music.js";
import { canSplit, fileSecond, isSong, markAt, songAt, songsOf, trimmed } from "../model/songs.js";
import { changeUnit } from "../model/panel.js";
import { clamp } from "../model/stage.js";

const LABEL = 104; // 왼쪽 이름 칸의 폭
const keyOf = ({ kind, groupId, personId }) => kind ?? groupId ?? personId; // 줄의 이름표

// 누른 때부터 뗄 때까지 손을 따라간다. 막대 밖으로 나가도 놓치지 않는다
function follow(e, unit, onMove, onEnd) {
  const startX = e.clientX;
  const move = (event) => onMove((event.clientX - startX) / unit, event);
  const end = (event) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    window.removeEventListener("contextmenu", end);
    onEnd(event.type !== "pointerup");
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
  window.addEventListener("contextmenu", end); // 맥의 Ctrl+클릭. 메뉴가 뜨면 손을 뗀 것을 알 수 없다
}

export default function Flow({
  show, act, now, playing, total, selected, joined, group, picked, pickedItems, writing, size, height, onResize,
  onScrub, onPickItem, onPickItems, onMoveItem, onMoveItems, onMoveLine, onResizeItem, onSelectPerson, onSelectGroup, onSelectNobody, onSelectPiece, sounds, muted, onToggleMuted, metronome, onToggleMetronome, beatBar, onToggleBeat, onOpenSong, onMoveSong, onTrimSong, onSplitSong, onNameMark, onPickSong,
}) {
  const { unit } = size; // 시간 1이 몇 픽셀인지
  const step = tickStep(timeAtSecond(1) * unit); // 시간 눈금은 몇 초마다인지. 노래가 나오는 동안에만 나온다
  const songs = songsOf(act.items);
  const songNow = songAt(songs, now) ?? songs.find((s) => now > total - 0.001 && Math.abs(endOf(s) - now) < 0.001); // 노래로 끝나는 장은 맨 끝에서도 시간을 보여 준다
  const near = 12 / unit; // 12픽셀 안으로 다가가면 옆 막대에 붙는다
  const place = (from, to) => ({ left: from * unit, width: Math.max(4, (to - from) * unit - 3) });
  const scroller = useRef(null);
  const rows = useRef(null);
  const scrubbing = useRef(false);
  const [drag, setDrag] = useState(null); // 옮기거나 길이를 바꾸는 중인 막대 { id, t, d }. 다른 줄로 끄는 중이면 down(내려간 픽셀)과 row(놓일 줄)도 있다
  const [box, setBox] = useState(null); // Shift로 끌어서 그리는 네모 { left, top, width, height }
  const [tip, setTip] = useState(null); // 마우스를 올린 막대 { id, left, bottom }
  const heldIds = pickedItems.map((i) => i.id); // 함께 잡은 막대들
  const [naming, setNaming] = useState(null); // 이름표를 적는 중인 자리 { song, t, name }
  const [openGroups, setOpenGroups] = useState([]); // 구성원 줄을 펼친 그룹들

  // 막대 길이를 바꿔도 보던 곳이 그대로 있게. "지금"이 보이면 "지금"을, 아니면 가운데를 붙잡는다
  const drawnUnit = useRef(unit);
  useLayoutEffect(() => {
    const box = scroller.current;
    const old = drawnUnit.current;
    drawnUnit.current = unit;
    if (old === unit) return;
    const middle = (LABEL + box.clientWidth) / 2;
    const nowAt = LABEL + now * old - box.scrollLeft;
    const hold = nowAt >= LABEL && nowAt <= box.clientWidth ? nowAt : middle;
    const time = (box.scrollLeft + hold - LABEL) / old;
    box.scrollLeft = LABEL + time * unit - hold;
  }, [unit]);

  // 두 손가락을 벌리거나 ⌘+휠이면 막대 길이를 바꾼다
  // 줄이 다 보이거나 시간 띠만 남아서 위아래로 볼 것이 없으면, 마우스 휠로 옆으로 넘긴다
  const latest = useRef(null);
  latest.current = { size, onResize };
  useEffect(() => {
    const box = scroller.current;
    let turned = 0; // 조금씩 벌린 것을 모았다가 한 단계씩 바꾼다
    return listenWheel(box, {
      onPinch(factor) {
        turned += Math.log(factor);
        if (Math.abs(turned) < 0.25) return;
        const { size, onResize } = latest.current;
        onResize({ ...size, unit: changeUnit(size.unit, Math.sign(turned)) });
        turned = 0;
      },
      onScroll(dx, dy) {
        const moreRows = box.clientHeight > 50 && box.scrollHeight > box.clientHeight + 1;
        if (dx !== 0 || moreRows) return false;
        box.scrollLeft += dy;
        return true;
      },
    });
  }, []);

  // 핀이 켜져 있으면, 재생하는 동안 화면이 "지금"을 따라간다. 손으로 다른 곳을 넘겨 보면 저절로 꺼진다
  const [pinned, setPinned] = useState(true);
  const isPinned = useRef(true); // 화면을 다시 그리기 전에도 바로 알 수 있게 따로 둔다
  const viewOf = (box) => ({ left: box.scrollLeft, width: box.clientWidth, label: LABEL });
  const nowAt = LABEL + now * unit;

  function pin(on) {
    isPinned.current = on;
    setPinned(on);
  }

  function showNow() {
    const box = scroller.current;
    const left = leftFor(viewOf(box), nowAt);
    if (left !== box.scrollLeft) box.scrollLeft = left;
  }

  // 재생 중에 말하는 사람의 줄이 가려져 있으면 보이게 한다. 줄의 순서는 그대로다
  const speech = playing ? speechAt(act.items, now) : undefined;
  function topForSpeech(box) {
    const row = speech && rows.current.querySelector(`[data-row="${CSS.escape(keyOf(speech))}"]`);
    if (!row) return box.scrollTop;
    const ruler = rows.current.querySelector(".ruler").offsetHeight;
    return topFor({ top: box.scrollTop, height: box.clientHeight, ruler }, { top: row.offsetTop, height: row.offsetHeight });
  }
  function showSpeech() {
    const box = scroller.current;
    const top = topForSpeech(box);
    if (top !== box.scrollTop) box.scrollTop = top;
  }
  // 그리자마자 옮긴다. 늦으면 noticeScroll이 손으로 넘긴 것으로 안다
  useLayoutEffect(() => { if (isPinned.current) showSpeech(); }, [speech?.id]);

  const lastNow = useRef(now);
  useEffect(() => {
    const jumped = Math.abs(now - lastNow.current) > 0.5; // 버튼으로 넘긴 것. 재생은 조금씩 간다
    lastNow.current = now;
    if (!scrubbing.current && (isPinned.current || jumped || !playing)) showNow();
  }, [now]);

  function noticeScroll(e) {
    const box = e.currentTarget;
    const hidden = !isInView(viewOf(box), nowAt) || Math.abs(topForSpeech(box) - box.scrollTop) > 1; // 1픽셀은 반올림
    if (playing && isPinned.current && hidden) pin(false);
  }

  // 누른 곳으로 "지금"을 옮긴다
  function goTo({ clientX }) {
    const time = clamp((clientX - rows.current.getBoundingClientRect().left - LABEL) / unit, 0, total);
    onScrub(snapTime(act.items, time, { near }));
  }

  // Shift를 누른 채 끌면 네모에 닿은 막대를 모두 잡는다. 끌지 않고 막대를 누르면 그 막대를 더하거나 뺀다
  function boxPick(e, item) {
    e.stopPropagation();
    document.activeElement?.blur(); // 적던 글을 먼저 저장한다
    const spot = ({ clientX, clientY }) => {
      const { left, top } = rows.current.getBoundingClientRect();
      return { x: clientX - left, y: clientY - top };
    };
    const start = spot(e);
    let ids = null; // 아직 끌지 않았으면 null
    follow(
      e,
      unit,
      (_, event) => {
        const view = scroller.current.getBoundingClientRect();
        if (event.clientX > view.right - 20) scroller.current.scrollLeft += 12; // 가려진 곳까지 끌 수 있게
        else if (event.clientX < view.left + LABEL) scroller.current.scrollLeft -= 12;
        if (event.clientY > view.bottom - 20) scroller.current.scrollTop += 8;
        else if (event.clientY < view.top + 30) scroller.current.scrollTop -= 8;
        const end = spot(event);
        if (!ids && Math.hypot(end.x - start.x, end.y - start.y) < 5) return;
        const [left, top] = [Math.min(start.x, end.x), Math.min(start.y, end.y)];
        const [width, height] = [Math.abs(end.x - start.x), Math.abs(end.y - start.y)];
        const base = rows.current.getBoundingClientRect();
        ids = [...rows.current.querySelectorAll("[data-item]")].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left - base.left < left + width && r.right - base.left > left && r.top - base.top < top + height && r.bottom - base.top > top;
        }).map((el) => el.dataset.item);
        setBox({ left, top, width, height });
      },
      (cancelled) => {
        setBox(null);
        if (cancelled) return;
        if (ids) return onPickItems(ids);
        if (!item || isSong(item)) return;
        const held = picked?.kind === "item" ? [picked.id] : heldIds;
        onPickItems(held.includes(item.id) ? held.filter((id) => id !== item.id) : [...held, item.id]);
      },
    );
  }

  // 함께 잡은 막대 중 하나를 끌면 모두 같은 만큼 옮겨진다
  function dragHeld(e, item) {
    e.stopPropagation();
    const others = act.items.filter((i) => !heldIds.includes(i.id));
    const first = Math.min(...pickedItems.map((i) => i.t));
    let by = 0;
    let moved = false;
    follow(
      e,
      unit,
      (dt) => {
        if (Math.abs(dt * unit) > 4) moved = true;
        if (!moved) return;
        by = Math.max(-first, snapTime(others, Math.max(0, item.t + dt), { length: item.d, near }) - item.t);
        setDrag({ held: true, by });
      },
      (cancelled) => {
        setDrag(null);
        if (cancelled) return;
        if (!moved) onPickItem(item);
        else if (by !== 0) onMoveItems(by);
      },
    );
  }

  function scrub(e) {
    if (e.button !== 0) return;
    if (e.shiftKey) return boxPick(e);
    scrubbing.current = true;
    document.activeElement?.blur(); // 적던 메모를 먼저 저장한다
    goTo(e);
    follow(e, unit, (_, event) => goTo(event), () => { scrubbing.current = false; });
  }

  function dragItem(e, item, onClick = onPickItem, onDrop = onMoveItem) {
    if (e.button !== 0) return;
    if (e.shiftKey) return boxPick(e, item);
    if (heldIds.includes(item.id)) return dragHeld(e, item);
    e.stopPropagation(); // 뒤의 빈 곳까지 눌린 것으로 보지 않게
    let t = item.t;
    let moved = false;
    let dest; // 놓으면 옮겨 갈 다른 줄. 제 줄이면 없다
    const box = scroller.current;
    const [startY, startScroll] = [e.clientY, box.scrollTop];
    const places = item.type === "line" ? placesFor(show, item) : []; // 글 막대만 다른 줄로 간다
    follow(
      e,
      unit,
      (by, event) => {
        const down = places.length > 0 ? event.clientY - startY + box.scrollTop - startScroll : 0;
        if (Math.abs(by * unit) > 4 || Math.abs(down) > 8) moved = true;
        if (!moved) return;
        if (places.length > 0) {
          const { top, bottom } = box.getBoundingClientRect();
          if (event.clientY > bottom - 20) box.scrollTop += 8; // 가려진 줄까지 끌 수 있게
          else if (event.clientY < top + 40) box.scrollTop -= 8;
          const row = [...rows.current.querySelectorAll("[data-row]")].find((el) => {
            const r = el.getBoundingClientRect();
            return event.clientY >= r.top && event.clientY < r.bottom;
          });
          dest = row && places.find(({ owner }) => keyOf(owner) === row.dataset.row);
        }
        if (dest && Math.abs(by * unit) < 12) by = 0; // 위아래로 끌면 손이 조금 흔들려도 때는 그대로다
        const others = isSong(item) ? act.items.filter((i) => songAt(songs, i.t) !== item) : act.items; // 노래는 함께 가는 제 안의 막대에 붙지 않는다
        t = snapTime(others, Math.max(0, item.t + by), { skipId: item.id, length: item.d, near });
        setDrag({ id: item.id, t, d: item.d, down, row: dest && keyOf(dest.owner) });
      },
      (cancelled) => {
        setDrag(null);
        if (cancelled) return;
        if (moved && dest) onMoveLine(item, dest, t);
        else if (moved && t !== item.t) onDrop(item, t);
        else onClick(item);
      },
    );
  }

  // 막대의 오른쪽 끝을 끌어 길이를 바꾼다
  function dragEnd(e, item) {
    if (e.button !== 0 || e.shiftKey) return; // Shift면 막대를 잡는 것이다
    e.stopPropagation(); // 막대를 옮기는 것으로 보지 않게
    let d = item.d;
    let moved = false;
    follow(
      e,
      unit,
      (by) => {
        if (Math.abs(by * unit) > 4) moved = true;
        if (!moved) return;
        d = Math.max(0.5, snapTime(act.items, endOf(item) + by, { skipId: item.id, near }) - item.t);
        setDrag({ id: item.id, t: item.t, d });
      },
      (cancelled) => {
        setDrag(null);
        if (cancelled) return;
        if (moved && d !== item.d) onResizeItem(item, d);
        else onPickItem(item);
      },
    );
  }

  // 노래의 왼쪽 끝(start)이나 오른쪽 끝(end)을 끌어 앞뒤를 덜어 낸다. 덜어 낸 곳은 다시 끌면 돌아온다
  function dragSongEnd(e, song, side) {
    if (e.button !== 0 || e.shiftKey) return;
    e.stopPropagation(); // 노래를 옮기는 것으로 보지 않게
    const edge = side === "start" ? song.t : endOf(song);
    let t = edge;
    follow(
      e,
      unit,
      (by) => {
        if (t === edge && Math.abs(by * unit) <= 4) return;
        t = snapTime(act.items, Math.max(0, edge + by), { skipId: song.id, near });
        setDrag(trimmed(act.items, song, side, t));
      },
      (cancelled) => {
        setDrag(null);
        if (!cancelled && t !== edge) onTrimSong(song, side, t);
      },
    );
  }

  const ownerOf = (item) => show.groups.find((g) => g.id === item.groupId) ?? show.people.find((p) => p.id === item.personId) ?? act.setPieces.find((p) => p.id === item.pieceId);

  const nameOf = (item) => ownerOf(item)?.name ?? NOTE_KINDS[item.kind];
  const colorOf = (item) => ownerOf(item)?.color ?? (item.pieceId ? PIECE_COLOR : "#777");
  const textOf = (item) => (item.type === "move" ? item.memo || "이동" : item.text);

  // 막대 바로 위에 띄운다. 오른쪽 끝에서는 화면 밖으로 나가지 않게 당긴다. 340은 .bar-tip의 폭
  function showTip(e, item) {
    if (e.buttons > 0) return; // 다른 막대를 끌고 지나가는 중
    const { top } = e.currentTarget.getBoundingClientRect();
    setTip({ id: item.id, left: clamp(e.clientX - 20, 8, window.innerWidth - 348), bottom: window.innerHeight - top + 6 });
  }

  function bar(item) {
    const held = heldIds.includes(item.id);
    const { t, d } = drag?.id === item.id ? drag : held && drag?.held ? { t: item.t + drag.by, d: item.d } : item;
    const dim = selected.length > 0 && !moversOf(item).some((id) => selected.includes(id) || joined.includes(id));
    const className = ["item", item.type, (held || picked?.id === item.id) && "picked", dim && "dim", drag?.id === item.id && "dragging", d * unit < 20 && "tiny"];
    const text = textOf(item);
    return (
      <div
        key={item.id}
        data-item={item.id}
        className={className.filter(Boolean).join(" ")}
        style={{ ...place(t, t + d), translate: drag?.id === item.id && drag.down ? `0 ${drag.down}px` : undefined, "--color": colorOf(item) }}
        onPointerEnter={(e) => showTip(e, item)}
        onPointerLeave={() => setTip(null)}
        onPointerDown={(e) => { setTip(null); dragItem(e, item); }}
      >
        {text}
        <i className={d * unit < 24 ? "grip thin" : "grip"} onPointerDown={(e) => dragEnd(e, item)} />
      </div>
    );
  }

  // 그룹과 함께 움직이는 시간을 구성원 줄에 얇은 띠로 보여 준다
  const ghost = (item) => (
    <div
      key={`ghost-${item.id}`}
      className="ghost"
      style={{ ...place(item.t, endOf(item)), background: ownerOf(item).color }}
      title={`${ownerOf(item).name}: 함께 이동`}
      onPointerDown={(e) => dragItem(e, item)}
    />
  );

  const tipped = tip && act.items.find((i) => i.id === tip.id); // 지운 막대면 없다
  const shown = new Set(); // 이미 줄을 그린 사람. 여러 그룹에 들어 있어도 한 줄만 그린다
  function personRow(person, inGroup = false) {
    shown.add(person.id);
    const own = act.items.filter((i) => i.personId === person.id);
    const together = act.items.filter((i) => i.groupId && i.type === "move" && membersOf(i).includes(person.id));
    return (
      <Row key={person.id} id={person.id} target={drag?.row} onScrub={scrub} label={
        <button className={inGroup ? "label member" : "label"} aria-pressed={selected.includes(person.id)} onClick={(e) => onSelectPerson(person.id, e.shiftKey)}>
          <i className="color-dot" style={{ background: person.color }} />
          {inGroup && person.mark ? `${person.mark}번` : person.name}
        </button>
      }>
        {together.map(ghost)}
        {own.map(bar)}
      </Row>
    );
  }

  function groupRows(g) {
    const open = openGroups.includes(g.id);
    const toggle = () => setOpenGroups(open ? openGroups.filter((id) => id !== g.id) : [...openGroups, g.id]);
    // 접혀 있어도 따로 움직이거나 말한 사람과, 혼자 고른 사람의 줄은 보인다
    const members = g.memberIds.filter((id) => !shown.has(id) && (open || selected.join() === id || act.items.some((i) => i.personId === id)));
    if (!open) g.memberIds.forEach((id) => shown.add(id));
    return [
      <Row key={g.id} id={g.id} target={drag?.row} onScrub={scrub} label={
        <div className="label group-label">
          <button className="fold" aria-expanded={open} aria-label={`${g.name} 구성원 ${open ? "접기" : "펼치기"}`} onClick={toggle}>{open ? "▾" : "▸"}</button>
          <button aria-pressed={group === g} onClick={() => onSelectGroup(g)}>{g.name} {g.memberIds.length}</button>
        </div>
      }>
        {act.items.filter((i) => i.groupId === g.id).map(bar)}
      </Row>,
      ...members.map((id) => personRow(show.people.find((p) => p.id === id), true)),
    ];
  }

  const groupPart = show.groups.flatMap(groupRows);
  const peoplePart = show.people.filter((p) => !shown.has(p.id)).map((p) => personRow(p));

  return (
    <div className="flow" ref={scroller} onScroll={noticeScroll} aria-label="흐름" style={{ height }}>
      <div className="rows" ref={rows} style={{ width: LABEL + Math.max(now, total) * unit + 260 }}>
        <div className="row ruler">
          <div className="label">
            흐름
            <IconButton
              shape="pin"
              name={pinned ? "‘지금’ 따라가기 끄기" : "‘지금’ 따라가기"}
              className="pin"
              aria-pressed={pinned}
              onClick={() => { if (!pinned) { showNow(); showSpeech(); } pin(!pinned); }}
            />
          </div>
          <div className="lane" onPointerDown={scrub}>
            {songs.flatMap((song) => ticksOf(secondsAt(song.d), step, song.from) // 앞을 덜어 내도 파일의 시간을 보여 준다
              .map((second) => ({ second, t: song.t + timeAtSecond(second - (song.from ?? 0)) }))
              .filter(({ t }) => Math.abs(t - song.t) < 0.001 || (endOf(song) - t) * unit > 32) // 끝에 붙은 눈금은 다음 노래의 0:00과 겹친다
              .map(({ second, t }) => <span key={`${song.id}-${second}`} className="tick" style={{ left: t * unit }}>{clockText(second)}</span>))}
          </div>
        </div>
        {songs.length > 0 && (
          <Row onScrub={scrub} label={
            <div className="label group-label song-label">
              <button className="fold" aria-expanded={Boolean(beatBar)} aria-label={`박자 칸 ${beatBar ? "접기" : "펼치기"}`} title={`박자 칸 ${beatBar ? "접기" : "펼치기"}`} onClick={onToggleBeat}>{beatBar ? "▾" : "▸"}</button>
              음악
              <IconButton shape={muted ? "soundOff" : "sound"} name={muted ? "음악 소리 켜기" : "음악 소리 끄기"} className="mute" onClick={onToggleMuted} />
              <IconButton shape="metronome" name={metronome ? "메트로놈 끄기" : "메트로놈 켜기"} className="mute" aria-pressed={metronome} onClick={onToggleMetronome} />
            </div>
          }>
            {songs.map((song) => (
              <SongBar
                key={song.id}
                song={song}
                shape={drag?.id === song.id ? drag : song}
                sound={sounds[song.id]}
                muted={muted}
                picked={picked?.id === song.id}
                unit={unit}
                step={step}
                place={place}
                onGrab={(e, onClick) => dragItem(e, song, onClick, onMoveSong)}
                onGrabEnd={(e, side) => dragSongEnd(e, song, side)}
                onPress={(e) => { document.activeElement?.blur(); goTo(e); onPickSong(song); }}
                onPressMark={(mark) => { document.activeElement?.blur(); onScrub(mark.t); onPickSong(song); }}
                onPick={() => onPickSong(song)}
                onOpen={() => onOpenSong(song)}
              />
            ))}
            {!playing && !drag && !naming && songNow && sounds[songNow.id]?.status !== "missing" && now < endOf(songNow) - 0.001 && (
              <div className="song-tools" style={{ left: Math.max(now * unit + 5, songNow.t * unit + 40) }} onPointerDown={(e) => e.stopPropagation()}>
                <IconButton shape="tag" name={markAt(songNow, now) ? "이름표 수정" : "여기에 이름표 붙이기"} hint="전주, 1절, 후렴" onClick={() => setNaming({ song: songNow, t: now, name: markAt(songNow, now)?.name ?? "" })} />
                {canSplit(songNow, now) && <IconButton shape="cut" name="여기서 음악을 둘로 나누기" hint="S" onClick={onSplitSong} />}
              </div>
            )}
            {naming && (
              <MarkInput
                name={naming.name}
                left={Math.max(naming.t * unit + 5, naming.song.t * unit + 40)}
                onDone={(name) => { setNaming(null); if (name !== null && name.trim() !== naming.name) onNameMark(naming.song, naming.t, name); }}
              />
            )}
          </Row>
        )}
        {beatBar && <div className="row beat"><div className="label">박자</div>{beatBar}</div>}
        {groupPart}
        {peoplePart}
        {act.setPieces.map((piece) => ({ piece, moves: act.items.filter((i) => i.pieceId === piece.id) })).filter(({ moves }) => moves.length > 0).map(({ piece, moves }) => (
          <Row key={piece.id} onScrub={scrub} single label={
            <button className="label" aria-pressed={picked?.id === piece.id || joined.includes(piece.id)} onClick={(e) => onSelectPiece(piece, e.shiftKey)}>
              <i className="color-dot square" style={{ background: PIECE_COLOR }} />
              {piece.name}
            </button>
          }>
            {moves.map(bar)}
          </Row>
        ))}
        {Object.entries(NOTE_KINDS).map(([kind, name]) => (
          <Row key={kind} id={kind} target={drag?.row} onScrub={scrub} single label={<button className="label" aria-pressed={selected.length === 0 && writing === kind} onClick={() => onSelectNobody(kind)}>{name}</button>}>
            {act.items.filter((i) => isNote(i) && i.kind === kind).map(bar)}
          </Row>
        ))}
        {box && <div className="pick-box" style={box} />}
        <div className="now" style={{ left: LABEL + now * unit }}><b>{songNow ? clockText(fileSecond(songNow, now)) : "지금"}</b></div>
      </div>
      {tipped && !playing && <BarTip name={nameOf(tipped)} color={colorOf(tipped)} text={textOf(tipped)} isLine={tipped.type === "line"} spot={tip} />}
    </div>
  );
}

// id: 글 막대를 끌어다 놓을 수 있는 줄의 이름표. target: 지금 놓일 줄
function Row({ label, id, target, single = false, onScrub, children }) {
  return (
    <div data-row={id} className={["row", single && "single", id && id === target && "drop"].filter(Boolean).join(" ")}>
      {label}
      <div className="lane" onPointerDown={onScrub}>{children}</div>
    </div>
  );
}
