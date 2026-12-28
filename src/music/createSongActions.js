import { newId } from "../common/newId.js";
import { EPS } from "../model/flow/flow.js";
import { editAct } from "../model/show/show.js";
import { addSong, fileOf, fileSecond, mixed, relinkSong, samePiece, setMark, songAt, splitSong, trimSong, trimmed } from "../model/music/songs.js";

const { moveItem, removeItem } = mixed;

// 적던 대사가 방금 저장되어 노래가 밀렸을 수 있다. 화면에서 본 song보다 얼마나 밀렸는지
const shiftOf = (items, song) => items.find((i) => i.id === song.id).t - song.t;

// 음악 막대에 하는 일들: 넣기, 빼기, 옮기기, 다듬기, 나누기, 이름표, 박자
// openedSong: 파일을 다시 고르는 노래. metronomeSong: 박자 칸에 나오는 노래. 없으면 null
export function createSongActions({ act, now, setPicked, say }, { changeItems, changeShow, settle, music, openedSong, metronomeSong, setFlowSize, wholeUnit }) {
  function putSong(song, push) {
    const items = openedSong ? relinkSong(act.items, openedSong.id, { ...song, file: song.id }) : addSong(act.items, song, now, push);
    changeItems(() => ({ items, now: items.find((i) => i.id === (openedSong ?? song).id).t }));
    if (openedSong) music.reload(fileOf(openedSong)); // 파일의 이름표가 그대로라서, 다시 읽으라고 알려 준다
    setFlowSize((size) => ({ ...size, unit: Math.min(size.unit, wholeUnit(items)) })); // 노래는 이동보다 훨씬 길다. 넣자마자 장 전체가 보이게
    say(openedSong ? `${song.name}: 음악 파일 다시 연결함` : `${song.name}: 음악 추가함. 끌기: 이동 / 선택 후 Delete: 삭제`);
  }
  // 다시 고른 파일이 이 노래에 맞는 길이인지
  const fits = (d) => relinkSong(act.items, openedSong.id, { name: "", d }) !== null;
  function takeSongOut(song) {
    settle();
    changeItems((items) => ({ items: removeItem(items, song.id), now }));
    setPicked(null);
    say("음악 삭제함. 되돌리기 가능");
  }
  // 파형을 누르면 "지금"이 거기로 가면서 노래도 골라진다. 고른 인물은 그대로라서, 이어서 대사를 적을 수 있다
  function pickSong(song) {
    setPicked({ kind: "song", id: song.id });
    say("음악 선택됨. 가위: 여기서 나누기 / Delete: 삭제");
  }
  function moveSong(song, t) {
    settle();
    setPicked({ kind: "song", id: song.id });
    changeItems((items) => moveItem(items, song.id, t));
    say("음악과 그 안의 이동을 옮김");
  }
  function dropSongEnd(song, side, t) {
    settle();
    setPicked({ kind: "song", id: song.id });
    const { d } = trimmed(act.items, song, side, t);
    if (Math.abs(d - song.d) < EPS) return say(side === "start" ? "앞으로 더 늘릴 수 없음. 앞에 자리가 없으면 음악을 오른쪽으로 먼저 이동" : "음악 파일의 끝. 더 늘릴 수 없음");
    changeItems((items) => ({ items: trimSong(items, song.id, side, t + shiftOf(items, song)), now }));
    say(d < song.d ? "음악 자름. 끝을 다시 끌면 복원" : "자른 부분 복원함");
  }
  // 음악의 구간에 이름표를 붙인다. 이름이 비었으면 없앤다
  function nameMark(song, t, name) {
    changeItems((items) => ({ items: items.map((i) => (i.id === song.id ? setMark(i, fileSecond(song, t), name) : i)), now }));
    say(name.trim() ? `‘${name.trim()}’ 이름표 추가함. 누르기: ‘지금’을 그곳으로 이동` : "이름표 삭제함. 되돌리기 가능");
  }
  // "지금"에서 음악을 둘로 나눈다. 재생 중이면 들리는 자리에서 나눈다
  function splitHere() {
    const t = music.heard() ?? now;
    const song = songAt(act.items, t);
    if (!song) return say("음악 나누기: ‘지금’을 음악 안에 놓아야 함");
    const id = newId();
    if (!splitSong(act.items, song.id, t, id)) return say("음악의 끝에 너무 가까워 나눌 수 없음");
    settle();
    changeItems((items) => {
      const at = t + shiftOf(items, song);
      return { items: splitSong(items, song.id, at, id), now: at };
    });
    setPicked({ kind: "song", id });
    say("음악을 둘로 나눔. 필요 없는 쪽 선택 후 Delete: 삭제");
  }
  // 나눈 노래면 같은 파일의 조각을 모두 바꾼다. 같은 노래의 빠르기나 첫 박을 이어서 고친 것은 되돌리기 한 번으로 묶인다
  const changeBeat = (values) =>
    changeShow((s, index) => editAct(s, index, (a) => ({ ...a, items: a.items.map((i) => (samePiece(metronomeSong)(i) ? { ...i, ...values } : i)) })), `beat-${metronomeSong.id}-${Object.keys(values)}`);
  function putFirstBeat() {
    const t = music.heard() ?? now; // 소리가 나면 들리는 소리로 잰다
    if (songAt(act.items, t) !== metronomeSong) return say("‘지금’을 이 음악 안에 놓은 뒤 누르기");
    changeBeat({ firstBeat: fileSecond(metronomeSong, t) });
    say("첫 박 지정함. 미세 조절: −, +");
  }

  return { putSong, fits, takeSongOut, pickSong, moveSong, dropSongEnd, nameMark, splitHere, changeBeat, putFirstBeat };
}
