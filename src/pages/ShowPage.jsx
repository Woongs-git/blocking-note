import { useEffect, useRef, useState } from "react";
import Flow from "../flow/Flow.jsx";
import DragEdge from "../common/DragEdge.jsx";
import ConfirmDialog from "../common/ConfirmDialog.jsx";
import PieceBar, { DrawBar } from "../stage/PieceBar.jsx";
import PickBar from "../stage/PickBar.jsx";
import LineInput, { MemoInput, PaceSelect } from "../flow/LineInput.jsx";
import MembersDialog from "../cast/MembersDialog.jsx";
import MetronomeBar from "../music/MetronomeBar.jsx";
import MusicDialog from "../music/MusicDialog.jsx";
import NamesDialog from "../cast/NamesDialog.jsx";
import IconButton from "../common/IconButton.jsx";
import Player from "../flow/Player.jsx";
import Script from "../script/Script.jsx";
import ScriptDialog from "../script/ScriptDialog.jsx";
import ActTabs from "./ActTabs.jsx";
import FileMenu from "./FileMenu.jsx";
import SaveMenu from "./SaveMenu.jsx";
import ShowInfo from "./ShowInfo.jsx";
import SidePanel from "../common/SidePanel.jsx";
import Stage from "../stage/Stage.jsx";
import TimeLine from "../flow/TimeLine.jsx";
import ThemeButton from "../common/ThemeButton.jsx";
import TitleInput from "../common/TitleInput.jsx";
import { settings } from "../common/browserStorage.js";
import { pathOf, positionAt } from "../model/stage/act.js";
import { EPS, lineLength, membersOf, moveItems, nextSpeed, sameWords, speedText, stopAfter, stopBefore, talkTime, totalOf } from "../model/flow/flow.js";
import { FLOW, flowHeight, readFlow, readPanel, fitUnit, unitFor } from "../model/flow/panel.js";
import { fileOf, isSong, linesAfter, mixed, songNear } from "../model/music/songs.js";
import { NOTE_KINDS, moveNote } from "../model/flow/notes.js";
import { isBehind, moveLength, PACES } from "../model/stage/path.js";
import { insertScript, removeRows } from "../model/script/script.js";
import {
  addAct, addEnsemble, addGroup, addPeople, cleanStaff, editAct, moveAct, ownItems, removeAct, removePeople,
  renameGroup, renamePerson, resizeStage, sameMembers, setMembers, setStarts, ungroup, updateSetPiece,
} from "../model/show/show.js";
import { BACK, clampOffset, positionLabel, readGridSize } from "../model/stage/stage.js";
import { newId } from "../common/newId.js";
import { usePlayback } from "../flow/usePlayback.js";
import { createDraw } from "../stage/createDraw.js";
import { createPieceActions } from "../stage/createPieceActions.js";
import { createSongActions } from "../music/createSongActions.js";
import { useEditor } from "./useEditor.js";
import { KEYS } from "../common/keys.js";
import { useSwitch } from "../common/useSwitch.js";
import { NOT_SHOW_FILE, download, pickedShow } from "./showFiles.js";
import { usePresenting } from "./usePresenting.js";
import { useShortcuts } from "./useShortcuts.js";
import { useMetronome } from "../music/useMetronome.js";
import { useMusic } from "../music/useMusic.js";

const BACKSTAGE_KEY = "blocking-note-backstage";
const MUTED_KEY = "blocking-note-muted";
const METRONOME_KEY = "blocking-note-metronome";
const SNAP_KEY = "blocking-note-snap";
const GRID_KEY = "blocking-note-grid";
const GRID_SIZE_KEY = "blocking-note-grid-size";
const PANEL_KEY = "blocking-note-script-panel";
const FLOW_KEY = "blocking-note-flow-panel";

const MANY_ROWS = `Shift, ${KEYS.command}+클릭: 여러 줄 선택`;
const PLACE_GUIDE = `${KEYS.command}+끌기: 시작 자리 이동`;

const countOf = (items, type) => items.filter((i) => i.type === type).length;

// 막대를 넣고 고치고 옮기는 방법. 노래가 나오는 동안에는 다른 막대가 밀리지 않는다
const { insertItems, moveItem, removeItem, replaceItems, resizeItem } = mixed;

export default function ShowPage({ userId, show: opened, draft, shows, saved, onSave, onSaveNow, onOpenNew, onLeave }) {
  const editor = useEditor(opened, onSave);
  const { show, act, actIndex, now, total, selected, joined, select, group, picked, setPicked, pickedItem, pickedPiece, pickedSong, pickedItems, change, say } = editor;
  const { stage } = show;
  const [muted, toggleMuted] = useSwitch(MUTED_KEY, false); // 음악 소리만 껐는지
  const [metronome, toggleMetronome] = useSwitch(METRONOME_KEY); // 음악과 함께 메트로놈이 울리는지
  const [beatOpen, setBeatOpen] = useState(false); // 박자를 적는 칸을 펼쳤는지. 메트로놈을 켜고 끄는 것과는 따로다
  const music = useMusic(userId, act.items.filter(isSong), muted);

  const [dialog, setDialog] = useState(show.people.length === 0 ? "names" : null); // 묻는 창 { people, name } | "deleteAct" | "names" | "info" | "members" | "script" | "music" | { songId }
  const scriptDraft = draft.script; // 대본 넣기 창에 적다 만 글. 창을 닫았다 열어도 남아 있다
  const [form, setForm] = useState(null); // 이름 칸이 열려 있으면 무엇의 이름인지 { kind, id 또는 ids }. 고른 것이 바뀌어도 처음 연 대상을 고친다
  const [writing, setWriting] = useState("cue"); // 아무도 고르지 않고 적으면 무엇이 되는지. "direction"(지문) | "cue"(음향·조명)
  const [dragText, setDragText] = useState(null); // 끄는 동안 보여 줄 "민수 → 하수 8 · 업 4"
  const { speed, rate, play, changeRate, pause, jump } = usePlayback(editor, music);
  const playing = speed !== 0;
  useMetronome(metronome, speed, act.items, music.heard);
  const [clicked, setClicked] = useState(null); // 방금 직접 누른 배역들
  const [grid, toggleGrid] = useSwitch(GRID_KEY); // 무대 격자
  const [gridSize, setGridSize] = useState(() => readGridSize(settings.read(GRID_SIZE_KEY))); // 격자 한 칸(미터)
  const [backstage, switchBackstage] = useSwitch(BACKSTAGE_KEY); // 백스테이지를 보일지
  const [drawing, setDrawing] = useState(null); // 그리는 중인 대도구의 모양. "box" | "round" | "free"
  const [freshPiece, setFreshPiece] = useState(null); // 방금 그린 대도구의 id. 이름 칸에 바로 적게 한다
  const [movingPiece, setMovingPiece] = useState(null); // "이동"을 켠 대도구의 id. 끌면 자리가 바뀌는 대신 길이 그려진다
  const [snap, toggleSnap] = useSwitch(SNAP_KEY); // 대도구를 0.5미터에 맞출지
  const [panel, setPanel] = useState(() => readPanel(settings.read(PANEL_KEY))); // 대본 칸 { width, hidden }
  useEffect(() => settings.save(PANEL_KEY, JSON.stringify(panel)), [panel]);
  const [flowSize, setFlowSize] = useState(() => readFlow(settings.read(FLOW_KEY))); // 막대 칸 { height, unit, hidden }
  useEffect(() => settings.save(FLOW_KEY, JSON.stringify(flowSize)), [flowSize]);
  const flowTall = flowHeight(flowSize.height ?? window.innerHeight / 4, window.innerHeight);
  const [pinned, setPinned] = useState(true); // 재생하는 동안 막대 칸이 "지금"을 따라가는지

  const personOf = (id) => show.people.find((p) => p.id === id);
  const pieceOf = (id) => act.setPieces.find((p) => p.id === id);
  const piecesText = (ids) => (ids.length > 3 ? `대도구 ${ids.length}개` : ids.map((id) => pieceOf(id).name).join(", "));
  const namesOf = (ids) => (ids.length > 3 ? `${ids.length}명` : ids.map((id) => personOf(id).name).join(", "));

  // ── 재생 ──
  function togglePlay() {
    if (playing) return pause();
    if (total === 0) return say("재생할 내용 없음. 길, 대사, 음악 중 하나 추가 필요");
    settle();
    setPicked(null);
    say("");
    play(now >= total - 0.001 ? 0 : now);
  }

  // ── 하나씩 넘기기 ──
  const [steppedTo, setSteppedTo] = useState(null);
  // 넘겨서 와 있는 동안에는, 여기서 시작하는 이동의 화살표를 미리 보여 준다
  const stepping = !playing && !pickedItem && steppedTo === now;
  const nextStop = stopAfter(act.items, now);
  const previousStop = stopBefore(act.items, now);

  function step(to) {
    if (to === null) return;
    if (playing) jump(to); // 재생하던 중이면 거기서부터 이어서 재생한다
    else settle();
    setPicked(null);
    setClicked(null);
    editor.setNow(to);
    setSteppedTo(to);
    say("");
  }

  // 시간 띠나 얇은 시간 줄에서 누른 때로 간다
  function seek(t) {
    settle();
    setPicked(null);
    editor.setNow(t);
    say("");
  }

  // 다른 일을 시작하기 전에: 재생을 멈추고, 열린 이름 칸을 닫는다
  function settle() {
    pause();
    setForm(null);
    setDrawing(null);
  }

  function openDialog(next) {
    settle();
    setDialog(next);
  }

  function changeGridSize(size) {
    settings.save(GRID_SIZE_KEY, size);
    setGridSize(size);
    if (!grid) toggleGrid(); // 꺼 둔 채 크기를 고르면 켠다
  }

  function toggleBackstage() {
    switchBackstage();
    say(backstage ? "백스테이지 숨김. 그곳의 인물과 대도구도 보이지 않음" : "");
  }

  // ── 고치기 ──
  // key를 주면 같은 key로 이어서 고친 것이 되돌리기 한 번으로 묶인다
  const changeShow = (fn, key) => change((s) => ({ show: fn(s.show, s.actIndex) }), key);

  // fn: 막대들 → { items, now }
  const changeItems = (fn) =>
    change((s) => {
      const result = fn(s.show.acts[s.actIndex].items);
      return { show: editAct(s.show, s.actIndex, (a) => ({ ...a, items: result.items })), now: result.now };
    });

  // ── 고르기 ──
  // 배역을 직접 눌러 고른다. 그 바로 다음의 Delete만 배역을 지운다.
  // 길을 그린 뒤에도 배역은 골라져 있어서, 이 구분이 없으면 길을 지우려다 배역과 동선을 모두 지운다
  function clickPeople(ids, groupId, pieceIds) {
    setDrawing(null);
    const nextPicked = pickedPiece || pickedItems.length > 0 ? null : picked;
    setPicked(nextPicked);
    select(ids, groupId, pieceIds);
    setClicked({ ids, show, picked: nextPicked });
  }
  // 누른 뒤에 무엇이든 고치거나 막대를 고르면 show나 picked가 달라져서 저절로 풀린다
  const canDeletePeople = selected.length > 0 && clicked?.show === show && clicked.picked === picked && sameMembers(clicked.ids, selected);

  function selectPerson(id, add = false) {
    pause();
    setForm(null);
    if (add) {
      // 대도구를 고른 채 Shift를 누르고 배역을 누르면 둘이 함께 골라진다
      const next = selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id];
      const pieceId = pickedPiece?.id ?? (selected.length === 0 ? pickedItem?.pieceId : null);
      return chooseTogether(next, undefined, pieceId ? [pieceId] : joined);
    }
    clickPeople([id]);
    say(`끌기: 길 그리기 / ${PLACE_GUIDE}${act.setPieces.length > 0 ? " / Shift+대도구 누르기: 함께 선택" : ""}`);
  }

  // 배역과 대도구를 함께 고른다. 어느 쪽을 잡고 끌어도 모두 같이 움직인다
  function chooseTogether(people, groupId, pieceIds) {
    clickPeople(people, groupId, pieceIds);
    say(people.length > 0 && pieceIds.length > 0 ? `${namesOf(people)}, ${piecesText(pieceIds)}: 하나를 끌기 / 갈 곳 누르기: 함께 이동` : "");
  }

  function joinPiece(piece) {
    pause();
    setForm(null);
    if (selected.length === 0) return pickPiece(piece);
    chooseTogether(selected, group?.id, joined.includes(piece.id) ? joined.filter((id) => id !== piece.id) : [...joined, piece.id]);
  }

  // 위쪽 버튼은 한 번 더 누르면 풀린다
  function togglePerson(id, add) {
    setForm(null);
    if (!add && sameMembers(selected, [id])) select([]);
    else selectPerson(id, add);
  }

  function toggleGroup(g) {
    pause();
    setForm(null);
    if (group === g) return select([]);
    clickPeople(g.memberIds, g.id);
    say(`${g.name} ${g.memberIds.length}명: 한 명을 끌기 / 갈 곳 누르기: 대형을 유지하며 이동`);
  }

  function pickMany(ids) {
    setForm(null);
    clickPeople(ids);
    say(ids.length > 1 ? `${ids.length}명 선택됨. 한 명을 끌기: 함께 이동 / ${PLACE_GUIDE}` : "");
  }

  // 고른 것(배역, 대도구, 막대)을 모두 놓는다. 아무것도 지우거나 옮기지 않는다
  const somethingPicked = selected.length > 0 || Boolean(pickedItem || pickedPiece || pickedSong) || pickedItems.length > 0;
  function cancelPick() {
    setForm(null);
    setDrawing(null);
    setPicked(null);
    select([]);
    say("");
  }

  function describe(item) {
    if (item.pieceId) {
      const path = pathOf(act, item, item.pieceId, stage);
      return `${act.setPieces.find((p) => p.id === item.pieceId).name}: ${positionLabel(path[0], stage)} → ${positionLabel(path.at(-1), stage)}. 대도구 끌기: 길 다시 그리기`;
    }
    if (item.groupId) return `${show.groups.find((g) => g.id === item.groupId).name}: ${item.memberIds.length}명이 함께 이동`;
    const path = pathOf(act, item, item.personId, stage);
    const [from, to] = [path[0], path.at(-1)].map((p) => positionLabel(p, stage));
    return `${personOf(item.personId).name}: ${isBehind(path, stage) && !from.startsWith("무대 뒤") && !to.startsWith("무대 뒤") ? "무대 뒤로 " : ""}${from} → ${to}`;
  }

  // 막대와 그 막대의 주인을 함께 골라 둔다
  function holdItem(item, owner = item) {
    setPicked({ kind: "item", id: item.id });
    select(membersOf(owner), owner.groupId);
  }

  function pickItem(item) {
    settle();
    holdItem(item);
    editor.goToItem(item.id);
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

  // ── 동선 ──
  // 방금 길을 그렸으면 { before: 그리기 전의 막대들, show }. 그 뒤에 무엇이든 고치면 풀린다
  const drawn = useRef(null);
  const drawnBefore = useRef(null);
  useEffect(() => {
    drawn.current = drawnBefore.current && { before: drawnBefore.current, show };
    drawnBefore.current = null;
  }, [show]);
  function changeByDrawing(fn) {
    drawnBefore.current = act.items;
    changeItems(fn);
  }
  const draw = createDraw(editor, { changeItems: changeByDrawing, stepping, closeForm: () => setForm(null), namesOf, piecesText });

  function clickFloor(point) {
    if (pushing) {
      const from = positionAt(act, pushing, now, stage);
      return pushPiece(act.setPieces.find((p) => p.id === pushing), [{ x: 0, y: 0 }, { x: point.x - from.x, y: point.y - from.y }]);
    }
    if (pickedPiece) return setPicked(null);
    if (selected.length === 0) return say("인물 선택 후 갈 곳 누르기");
    const lead = positionAt(act, selected.at(-1), now, stage);
    const spots = [...selected, ...joined].map((id) => positionAt(act, id, now, stage));
    draw(selected, [{ x: 0, y: 0 }, clampOffset(spots, { x: point.x - lead.x, y: point.y - lead.y }, stage, backstage ? BACK : 0)], joined);
  }

  // 놓은 자리가 시작 자리가 되고, 바뀐 것이 보이게 처음 순간으로 간다
  // key: 화살표를 이어서 누르는 동안을 되돌리기 하나로 묶는 이름표
  function placeStarts(positions, key) {
    setForm(null);
    // 함께 고른 대도구도 섞여 있다
    const pieceIds = Object.keys(positions).filter(pieceOf);
    const people = Object.keys(positions).filter((id) => !pieceIds.includes(id));
    const placeAll = (s, i) => pieceIds.reduce((moved, id) => updateSetPiece(moved, i, id, { x: positions[id].x, y: positions[id].y }), setStarts(s, i, Object.fromEntries(people.map((id) => [id, positions[id]]))));
    pause(); // 재생 중이면 바뀐 자리가 보이지 않는다
    change((s) => ({ show: placeAll(s.show, s.actIndex), now: 0 }), key);
    setPicked(null);
    select(people, group?.id, pieceIds);
    say(`${namesOf(people)}${pieceIds.length > 0 ? `, ${piecesText(pieceIds)}` : ""}: 시작 자리 옮김`);
  }

  // 시작 자리를 화살표로 조금씩 옮긴다. by: [가로, 세로] 방향, step: 몇 미터씩
  function nudgeStarts(by, step) {
    const ids = [...selected, ...joined];
    const spots = ids.map((id) => act.starts[id] ?? pieceOf(id));
    const { x, y } = clampOffset(spots, { x: by[0] * step, y: by[1] * step }, stage, backstage ? BACK : 0);
    placeStarts(Object.fromEntries(ids.map((id, i) => [id, { x: spots[i].x + x, y: spots[i].y + y }])), `nudge-${act.id}-${ids.join()}`);
  }

  // ── 대본과 대사 ──
  function addScript(rows, owners) {
    scriptDraft.current = null;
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

  // 함께 하는 대사면 그 줄의 사람을 모두 고른다
  function pickRow(row) {
    pickItem(row.lines[0]);
    if (row.lines.length > 1) select(row.lines.flatMap(membersOf));
    const speaks = membersOf(row.lines[0]).length > 0;
    say(speaks ? `인물 끌기 / 갈 곳 누르기: 이 대사에서 이동 / ${MANY_ROWS}` : `인물 끌기: 여기서 이동 / ${MANY_ROWS}`);
  }

  // 고치는 중인 대사. 다 같이 하는 같은 말이면 여러 개다
  const editingLines = pickedItem?.type === "line" ? sameWords(act.items, pickedItem, selected) : [];
  const editingLine = editingLines[0] ?? null;

  // 대사의 길이는 글자 수를 따라간다. 지문과 음향·조명은 정해 둔 길이를 지킨다
  const rewrite = (line, text) => ({ ...line, text, d: membersOf(line).length > 0 ? lineLength(text) : line.d });

  function submitLine(text) {
    settle();
    if (editingLine) {
      changeItems((items) => replaceItems(items, editingLines.map((line) => rewrite(line, text))));
      say("수정함");
    } else {
      const owners = group ? [{ groupId: group.id, memberIds: group.memberIds }] : selected.length ? selected.map((personId) => ({ personId })) : [{ personId: null, kind: writing }];
      const added = owners.map((owner) => ({ id: newId(), type: "line", ...owner, d: owner.kind ? Math.min(5, lineLength(text)) : lineLength(text), text }));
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

  const everyone = `${selected.length}명`;
  const selectedName = group ? `${group.name} ${everyone}` : selected.length === 1 ? personOf(selected[0]).name : everyone;
  const lineOwner = group ?? (selected.length > 1 ? { name: `${selected.length}명 모두` } : personOf(selected[0]));

  // ── 막대 ──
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

  const pickedMoves = (pickedItem ? [pickedItem] : pickedItems).filter((i) => i.type === "move");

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

  // ── 배역, 그룹, 대도구 ──
  function addNames(names) {
    settle();
    const people = names.filter((n) => n.count === 1).map((n) => ({ id: newId(), name: n.name }));
    const ensembles = names.filter((n) => n.count > 1).map((n) => ({ ...n, groupId: newId() }));
    changeShow((s) => ensembles.reduce(addEnsemble, addPeople(s, people)));

    const last = ensembles.at(-1);
    if (last) select(Array.from({ length: last.count }, (_, i) => `${last.groupId}-${i + 1}`), last.groupId);
    const isFirst = act.items.length === 0;
    say(isFirst ? `끌기: 길 그리기 / ${PLACE_GUIDE}` : `${names.map((n) => n.name).join(", ")} 추가함`);
  }

  const forms = {
    group: { label: "그룹 이름 (예: 앙상블)", button: "묶기", submit: (name) => {
      const id = newId();
      changeShow((s) => addGroup(s, { id, name, memberIds: form.ids }));
      select(form.ids, id);
      say(`${name} 그룹 추가함. 막대 하나로 ${form.ids.length}명 함께 이동`);
    } },
    renameGroup: { label: "그룹 이름", button: "바꾸기", start: show.groups.find((g) => g.id === form?.id)?.name, submit: (name) => changeShow((s) => renameGroup(s, form.id, name)) },
    renamePerson: { label: "배역 이름", button: "바꾸기", start: personOf(form?.id)?.name, submit: (name) => changeShow((s) => renamePerson(s, form.id, name)) },
  };

  // 고른 사람을 모두 지우기 전에 묻는다. 앙상블을 골랐으면 앙상블 전체. 묻는 창에는 { people, name }을 넘긴다
  function askRemove(people = selected, name = selectedName) {
    openDialog({ people, name });
  }

  function removeSelected({ people, name }) {
    setPicked(null);
    changeShow((s) => removePeople(s, people));
    say(`${name}: 배역과 동선 삭제함. 되돌리기 가능`);
  }

  function dissolveGroup() {
    settle();
    setPicked(null);
    changeShow((s) => ungroup(s, group.id));
    say(`${group.name} 그룹 해제함. 이동은 각자의 막대로 유지`);
  }

  // ── 대도구 ──
  // 끌거나 누르면 길이 그려지는 대도구의 id: "이동"을 켰거나, 그 대도구의 이동 막대를 골랐을 때. 배역을 골랐으면 배역이 움직일 차례다
  const pushing = selected.length > 0 ? null : pickedItem?.pieceId ?? (pickedPiece && movingPiece === pickedPiece.id ? movingPiece : null);
  const { startDrawing, pickPiece, copyPiece, drawPiece, changePiece, toggleMoving, pushPiece, removePiece } = createPieceActions(editor, {
    changeItems, changeShow, settle, closeForm: () => setForm(null), snap, movingPiece, setMovingPiece, setDrawing, setFreshPiece,
  });

  // ── 음악 ──
  const laneWidth = () => window.innerWidth - 130; // 130은 이름 칸과 여백
  const wholeUnit = (items) => fitUnit(totalOf(items), laneWidth()); // 장 전체가 보이는 막대 길이
  const fitTo = (items) => setFlowSize((size) => ({ ...size, unit: unitFor(size.unit, totalOf(items), laneWidth()) }));
  // 서버에도 파일이 없어서 다시 고르는 노래
  const openedSong = dialog?.songId ? act.items.find((i) => i.id === dialog.songId) : null;
  const metronomeSong = beatOpen ? songNear(act.items, now) : null; // 박자 칸에 나오는 노래. 음악이 없는 장에는 없다
  const songActions = createSongActions(editor, { changeItems, changeShow, settle, music, openedSong, metronomeSong, setFlowSize, wholeUnit });
  const openSong = (song) => (music.sounds[song.id]?.status === "unreached" ? music.reload(fileOf(song)) : openDialog({ songId: song.id }));

  // ── 장 ──
  function goToAct(index) {
    settle();
    editor.goToAct(index);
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

  function saveInfo({ title, stage: size, staff }) {
    changeShow((s) => ({ ...resizeStage(s, size), title, staff: cleanStaff(staff) }));
    say("공연 정보 저장함");
  }

  function goBack() {
    if (!editor.canUndo) return;
    settle();
    editor.undo();
    say("되돌림");
  }

  // ── 무대만 보기 ──
  const { presenting, start: startPresenting, stop: stopPresenting } = usePresenting();
  function togglePresent() {
    if (presenting) return stopPresenting();
    cancelPick(); // 고른 표시가 무대에 남지 않게
    startPresenting();
  }

  function saveNow() {
    onSaveNow();
    if (draft.line.trim()) say("저장함. 적던 대사는 아직 넣지 않음. 대사 칸에서 Enter: 넣기");
  }

  // ── 단축키 ──
  function deleteChosen() {
    if (canDeletePeople) askRemove();
    else if (pickedPiece) removePiece();
    else if (pickedSong) songActions.takeSongOut(pickedSong);
    else if (pickedItem || pickedItems.length > 0) deletePicked();
    else if (selected.length > 0) say("배역 삭제: 무대에서 배역 선택 후 Delete / 방금 한 일 취소: 되돌리기");
  }

  useShortcuts({
    off: Boolean(dialog),
    viewOnly: presenting,
    canCancel: presenting || somethingPicked,
    canNudgeStarts: selected.length > 0,
    canNudgeItem: Boolean(pickedItem) || pickedItems.length > 0,
    onUndo: goBack,
    onSave: saveNow,
    onCancel: presenting ? stopPresenting : cancelPick,
    onNudgeStarts: nudgeStarts,
    onNudgeItem: nudgeItem,
    onDelete: deleteChosen,
    onSplit: songActions.splitHere,
    onStep: (way) => step(way > 0 ? nextStop : previousStop),
    onPlay: togglePlay,
  });

  let guide = "인물 끌기: 길 그리기 / 인물 선택 후 갈 곳 누르기: 직선 이동";
  if (show.people.length === 0) guide = "왼쪽 ‘배역’으로 인물 추가";
  if (playing) guide = speedText(speed);

  const single = selected.length === 1 ? personOf(selected[0]) : null;
  const openForm = form && { ...forms[form.kind], key: JSON.stringify(form) };
  // 고른 것으로 할 수 있는 일. 무대 위의 묶음(PickBar)에 차례로 나온다
  const pickActions = [
    single && { shape: "pencil", label: "이름 바꾸기", name: "배역 이름 바꾸기", run: () => setForm({ kind: "renamePerson", id: single.id }) },
    selected.length > 1 && !group && { shape: "group", label: "그룹 만들기", run: () => setForm({ kind: "group", ids: selected }) },
    group && { shape: "pencil", label: "이름 바꾸기", name: "그룹 이름 바꾸기", run: () => setForm({ kind: "renameGroup", id: group.id }) },
    group && { shape: "group", label: "구성원 바꾸기", run: () => openDialog("members") },
    group && { shape: "cut", label: "그룹 풀기", run: dissolveGroup },
    // Delete 키와 같은 것을 지운다. 막대를 골랐으면 배역이 아니라 막대다
    pickedItem && !canDeletePeople
      ? { shape: "trash", label: pickedItem.type === "move" ? "이동 삭제" : "글 삭제", keys: "Delete", danger: true, run: deletePicked }
      : selected.length > 0 && { shape: "trash", label: "배역 삭제", name: `${selectedName} 삭제`, keys: canDeletePeople ? "Delete" : undefined, danger: true, run: () => askRemove() },
  ].filter(Boolean);

  function exportFile() {
    download(show);
    say("공연을 파일로 내보냄. 음악 소리 제외");
  }

  async function importFile(input) {
    const show = await pickedShow(input, shows);
    if (show) onOpenNew(show);
    else if (show === null) say(NOT_SHOW_FILE);
  }

  // 마우스로 누른 버튼에는 커서를 남기지 않는다. 남으면 스페이스가 재생 대신 그 버튼을 또 누른다
  function leaveButton(e) {
    if (e.detail > 0) e.target.closest("button")?.blur();
  }

  return (
    <main className={presenting ? "show-page presenting" : "show-page"} onClickCapture={leaveButton}>
      <header className="bar">
        <IconButton shape="back" name="공연 목록" className="quiet" onClick={onLeave} />
        <TitleInput title={show.title} onSave={(title) => changeShow((s) => ({ ...s, title }))} />
        <IconButton shape="info" name="공연 정보" className="quiet" onClick={() => openDialog("info")} />
        <ActTabs acts={show.acts} actIndex={actIndex} onPick={goToAct} onMove={reorderAct} onAdd={newAct} onRemove={() => openDialog("deleteAct")} />
        <span className="space" />
        <SaveMenu {...saved} onSave={saveNow} />
        <FileMenu onExport={exportFile} onImport={importFile} />
        <ThemeButton />
        <IconButton shape="undo" name="되돌리기" keys={KEYS.undo} className="quiet" disabled={!editor.canUndo} onClick={goBack} />
      </header>

      <div className="work">
        <Stage
          show={show}
          act={act}
          now={now}
          selected={selected}
          joined={joined}
          pickedItem={pickedItem}
          pickedPiece={pickedPiece}
          pushing={pushing}
          playing={playing}
          grid={grid}
          gridSize={gridSize}
          stepping={stepping}
          drawing={drawing}
          snap={snap}
          backstage={backstage}
          onPick={selectPerson}
          onPickMany={pickMany}
          onDraw={draw}
          onPlace={placeStarts}
          onClickFloor={clickFloor}
          onClickOutside={cancelPick}
          onPickPiece={pickPiece}
          onJoinPiece={joinPiece}
          onPushPiece={pushPiece}
          onChangePiece={changePiece}
          onDrawPiece={drawPiece}
          onStopDrawing={cancelPick}
          onDragText={setDragText}
          onToggleGrid={toggleGrid}
          onGridSize={changeGridSize}
          onToggleBackstage={toggleBackstage}
          adds={
            <>
              <IconButton shape="person" name="배역 추가" text="배역" onClick={() => openDialog("names")} />
              <IconButton shape="table" name="대도구 추가" text="대도구" aria-pressed={Boolean(drawing)} onClick={() => (drawing ? cancelPick() : startDrawing("box"))} />
              <IconButton shape="note" name="음악 추가" text="음악" onClick={() => openDialog("music")} />
            </>
          }
        >
          {drawing ? (
            <DrawBar shape={drawing} onShape={startDrawing} snap={snap} onSnap={toggleSnap} onCancel={cancelPick} />
          ) : pickedPiece && !openForm ? (
            <PieceBar
              key={pickedPiece.id}
              piece={pickedPiece}
              fresh={freshPiece === pickedPiece.id}
              low={positionAt(act, pickedPiece.id, now, stage).y > stage.depth / 2}
              snap={snap}
              onSnap={toggleSnap}
              moving={Boolean(pushing)}
              onMoving={toggleMoving}
              onChange={(changes, key) => changeShow((s, i) => updateSetPiece(s, i, pickedPiece.id, changes), key)}
              onCopy={copyPiece}
              onRemove={removePiece}
              onCancel={cancelPick}
            />
          ) : <PickBar
            name={selected.length > 0 ? [selectedName, joined.length > 0 && piecesText(joined)].filter(Boolean).join(" + ") : (pickedItem && (pickedItem.type === "move" ? "이동 막대" : NOTE_KINDS[pickedItem.kind] ?? "대사 막대")) || (pickedMoves.length > 0 && `이동 막대 ${pickedMoves.length}개`)}
            color={single?.color ?? group?.color}
            actions={pickActions}
            form={openForm}
            onCancel={cancelPick}
            onCloseForm={() => setForm(null)}
          >
            {pickedMoves.length > 0 && <PaceSelect moves={pickedMoves} onChange={changePace} />}
            {pickedItem?.type === "move" && (
              <MemoInput
                item={pickedItem}
                onSave={(memo) => changeItems((items) => ({ items: items.map((i) => (i.id === pickedItem.id ? { ...i, memo } : i)), now }))}
              />
            )}
          </PickBar>}
          <p className={editor.message === NOT_SHOW_FILE && !dragText ? "guide bad" : "guide"} aria-live="polite">{dragText ?? (editor.message || guide)}</p>
        </Stage>
        {panel.hidden ? (
          <IconButton shape="addScript" name="대본 보기" text="대본" className="side-closed" onClick={() => setPanel({ ...panel, hidden: false })} />
        ) : (
          <SidePanel width={panel.width} onResize={(width) => setPanel({ ...panel, width })}>
            <Script
              key={act.id}
              show={show}
              act={act}
              now={now}
              pickedItem={pickedItem}
              pickedItems={pickedItems}
              onPickRow={pickRow}
              onPickRows={(rows) => pickItems(rows.flatMap((r) => [...r.lines, ...r.moves]).map((i) => i.id))}
              onPickMove={pickItem}
              onAdd={() => openDialog("script")}
              onStartErase={() => { settle(); setPicked(null); select([]); say(""); }}
              onErase={eraseRows}
              onHide={() => setPanel({ ...panel, hidden: true })}
            />
            <div className="writing">
              <LineInput draft={draft} owner={lineOwner} noteKind={editingLine?.kind ?? writing} editing={editingLine} onSubmit={submitLine} onSave={saveLine} />
            </div>
          </SidePanel>
        )}
      </div>

      {!flowSize.hidden && (
        <DragEdge
          axis="y"
          size={flowTall}
          min={FLOW.min}
          max={flowHeight(Infinity, window.innerHeight)}
          step={30}
          label="막대 칸 높이"
          title="끌기: 막대 칸 높이 조절 / 두 번 누르기: 처음 높이로"
          onResize={(tall) => setFlowSize({ ...flowSize, height: flowHeight(tall, window.innerHeight) })}
          onReset={() => setFlowSize({ ...flowSize, height: null })}
        />
      )}
      <Player
        playing={playing}
        rate={rate}
        canGoBack={previousStop !== null}
        canGoNext={nextStop !== null}
        onFirst={() => seek(0)}
        onPrevious={() => step(previousStop)}
        onToggle={togglePlay}
        onRate={() => changeRate(nextSpeed(rate), now)}
        onNext={() => step(nextStop)}
        onFit={() => setFlowSize({ ...flowSize, unit: wholeUnit(act.items) })}
        flowHidden={flowSize.hidden}
        onToggleFlow={() => setFlowSize({ ...flowSize, hidden: !flowSize.hidden })}
        presenting={presenting}
        onPresent={togglePresent}
        pinned={pinned}
        onPin={() => setPinned(!pinned)}
        hasMusic={act.items.some(isSong)}
        muted={muted}
        onToggleMuted={toggleMuted}
        metronome={metronome}
        onToggleMetronome={toggleMetronome}
        timeLine={(flowSize.hidden || presenting) && <TimeLine show={show} items={act.items} now={now} total={total} onSeek={seek} />}
      />

      {!flowSize.hidden && (
        <Flow
          show={show}
          act={act}
          now={now}
          playing={playing}
          total={total}
          selected={selected}
          joined={joined}
          group={group}
          picked={picked}
          pickedItems={pickedItems}
          size={flowSize}
          height={flowTall}
          onResize={setFlowSize}
          onScrub={seek}
          onPickItem={pickItem}
          onPickItems={pickItems}
          onMoveItem={dropItem}
          onMoveItems={dropItems}
          onMoveLine={dropLine}
          onResizeItem={stretchItem}
          onSelectPerson={togglePerson}
          onSelectGroup={toggleGroup}
          onSelectPiece={(piece, add) => { settle(); (add ? joinPiece : pickPiece)(piece); }}
          sounds={music.sounds}
          muted={muted}
          pinned={pinned}
          onPin={setPinned}
          beatBar={metronomeSong && <MetronomeBar song={metronomeSong} onBpm={(bpm) => songActions.changeBeat({ bpm })} onFirstBeat={(firstBeat) => songActions.changeBeat({ firstBeat })} onFirstBeatNow={songActions.putFirstBeat} />}
          onToggleBeat={() => setBeatOpen(!beatOpen)}
          onOpenSong={openSong}
          onMoveSong={songActions.moveSong}
          onTrimSong={songActions.dropSongEnd}
          onSplitSong={songActions.splitHere}
          onNameMark={songActions.nameMark}
          onPickSong={songActions.pickSong}
          writing={editingLine?.kind ?? writing}
          onSelectNobody={(kind) => { settle(); setPicked(null); select([]); setWriting(kind); }}
        />
      )}

      {dialog === "deleteAct" && (
        <ConfirmDialog title={`${actIndex + 1}장 삭제`} button={`${actIndex + 1}장 삭제`} onConfirm={deleteAct} onClose={() => setDialog(null)}>
          이 장의 대사·지문·음향 {countOf(act.items, "line")}개와 이동 {countOf(act.items, "move")}개도 함께 삭제됨. 다른 장은 유지
        </ConfirmDialog>
      )}
      {dialog?.people && (
        <ConfirmDialog title={dialog.people.length === 1 ? `${dialog.name} 배역 삭제` : `${dialog.name} 삭제`} button="삭제" onConfirm={() => removeSelected(dialog)} onClose={() => setDialog(null)}>
          모든 장에서 배역 삭제. 대사 {countOf(ownItems(show, dialog.people), "line")}개와 이동 {countOf(ownItems(show, dialog.people), "move")}개도 함께 삭제됨
        </ConfirmDialog>
      )}
      {dialog === "info" && <ShowInfo show={show} onSave={saveInfo} onClose={() => setDialog(null)} />}
      {(dialog === "music" || openedSong) && (
        <MusicDialog
          userId={userId}
          song={openedSong}
          fits={songActions.fits}
          hasLines={linesAfter(act.items, now)}
          onChoose={songActions.putSong}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "names" && <NamesDialog onSubmit={addNames} onClose={() => setDialog(null)} />}
      {dialog === "script" && <ScriptDialog draft={scriptDraft} show={show} hasItems={act.items.length > 0} onSubmit={addScript} onClose={() => setDialog(null)} />}
      {dialog === "members" && group && (
        <MembersDialog
          group={group}
          people={show.people}
          onSubmit={(ids) => { changeShow((s) => setMembers(s, group.id, ids)); select(ids, group.id); say(`${group.name}: 구성원 변경함`); }}
          onClose={() => setDialog(null)}
        />
      )}
    </main>
  );
}
