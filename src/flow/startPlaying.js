import { playTime } from "../model/flow.js";
import { syncTime } from "../model/music.js";
import { isJoined, songAt } from "../model/songs.js";

// 재생을 시작한다. 시간이 흐르는 만큼 "지금"을 옮기고, 노래 안에서는 소리에 맞춘다. 화면(React)은 모른다
// items: 지금의 막대들을 주는 함수(재생하는 사이에 고칠 수 있다). onEnd: 끝이나 처음에 닿았을 때
export function startPlaying({ from: first, speed, total, items, music, setNow, onEnd, say }) {
  let playFrom = first; // 재생을 시작한 "지금"
  let playStart = 0; // 재생을 시작한 진짜 시각
  let frame = null;
  let turn = 0; // 소리를 기다리는 사이에 멈추거나 다른 때로 갔는지 알 수 있게 센다
  let song = null; // 지금 나오는 노래의 id. 노래 사이의 대사에서는 null
  const songIdAt = (t) => (speed > 0 ? songAt(items(), t)?.id ?? null : null); // 뒤로 갈 때는 소리가 없다

  // 노래 안이면, 소리가 나기 시작한 다음에 사람들을 움직인다
  async function start(from) {
    cancelAnimationFrame(frame);
    const mine = ++turn;
    song = songIdAt(from);
    if (song) await music.play(from, speed).catch(() => { if (mine === turn) say("음악 재생 실패. 움직임만 재생"); });
    else music.stop();
    if (mine !== turn) return;
    playFrom = from;
    playStart = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function tick(time) {
    const at = playTime(playFrom, Math.max(0, time - playStart), total, speed);
    const next = at.done ? song : songIdAt(at.now);
    const byId = (id) => items().find((i) => i.id === id);
    if (next && song && next !== song && isJoined(byId(song), byId(next))) song = next; // 나눈 두 조각이 붙어 있으면 끊지 않고 이어서 튼다
    if (next !== song) { // 다음 노래가 시작되거나, 노래가 끝나고 대사로 넘어왔다
      const from = next ? Math.max(playFrom, songAt(items(), at.now).t) : at.now;
      setNow(from);
      return start(from);
    }
    const heard = at.done || speed < 0 ? at.now : syncTime(at.now, music.heard());
    if (heard !== at.now) { // 음악과 어긋났으면 음악에 맞춰 다시 센다
      playFrom = heard;
      playStart = time;
    }
    setNow(heard);
    if (at.done) {
      onEnd();
      say(speed < 0 ? "처음에 도달" : "재생 끝");
    } else frame = requestAnimationFrame(tick);
  }

  start(first);
  return {
    jump: start, // 다른 때로 건너뛰어 거기서부터 이어서 재생한다
    stop() {
      turn += 1;
      cancelAnimationFrame(frame);
      music.stop();
    },
  };
}
