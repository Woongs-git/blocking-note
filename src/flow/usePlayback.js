import { useEffect, useRef, useState } from "react";
import { playTime } from "../model/flow.js";
import { syncTime } from "../model/music.js";
import { isJoined, songAt } from "../model/songs.js";

// 재생. 시간이 흐르는 만큼 "지금"을 옮기고, 노래 안에서는 소리에 맞춘다
export function usePlayback({ act, total, setNow, say }, music) {
  const [speed, setSpeed] = useState(0); // 0 멈춤, 0.5 절반 빠르기, 1 재생, 2 두 배로 앞으로, -2 두 배로 뒤로
  const playFrom = useRef(0); // 재생을 시작한 "지금"
  const playStart = useRef(0); // 재생을 시작한 진짜 시각
  const restart = useRef(null); // 재생하는 중에 다른 때로 건너뛴다
  const itemsNow = useRef(null);
  itemsNow.current = act.items;

  useEffect(() => {
    if (speed === 0) return;
    let frame = null;
    let turn = 0; // 소리를 기다리는 사이에 멈추거나 다른 때로 갔는지 알 수 있게 센다
    let song = null; // 지금 나오는 노래의 id. 노래 사이의 대사에서는 null
    const songIdAt = (t) => (speed > 0 ? songAt(itemsNow.current, t)?.id ?? null : null); // 뒤로 갈 때는 소리가 없다

    // 노래 안이면, 소리가 나기 시작한 다음에 사람들을 움직인다
    async function start(from) {
      cancelAnimationFrame(frame);
      const mine = ++turn;
      song = songIdAt(from);
      if (song) await music.play(from, speed).catch(() => { if (mine === turn) say("음악 소리를 내지 못했어요. 움직임만 보여 드려요"); });
      else music.stop();
      if (mine !== turn) return;
      playFrom.current = from;
      playStart.current = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function tick(time) {
      const at = playTime(playFrom.current, Math.max(0, time - playStart.current), total, speed);
      const next = at.done ? song : songIdAt(at.now);
      const byId = (id) => itemsNow.current.find((i) => i.id === id);
      if (next && song && next !== song && isJoined(byId(song), byId(next))) song = next; // 나눈 두 조각이 붙어 있으면 끊지 않고 이어서 튼다
      if (next !== song) { // 다음 노래가 시작되거나, 노래가 끝나고 대사로 넘어왔다
        const from = next ? Math.max(playFrom.current, songAt(itemsNow.current, at.now).t) : at.now;
        setNow(from);
        return start(from);
      }
      const heard = at.done || speed < 0 ? at.now : syncTime(at.now, music.heard());
      if (heard !== at.now) { // 음악과 어긋났으면 음악에 맞춰 다시 센다
        playFrom.current = heard;
        playStart.current = time;
      }
      setNow(heard);
      if (at.done) {
        setSpeed(0);
        say(speed < 0 ? "처음까지 왔어요" : "끝까지 봤어요");
      } else frame = requestAnimationFrame(tick);
    }
    restart.current = start;
    start(playFrom.current);
    return () => {
      turn += 1;
      cancelAnimationFrame(frame);
      music.stop();
    };
  }, [speed]);

  return {
    speed,
    play(from, newSpeed) {
      playFrom.current = from;
      setSpeed(newSpeed);
    },
    pause: () => setSpeed(0),
    jump: (t) => restart.current(t), // 재생하던 중에만 쓴다. 거기서부터 이어서 재생한다
  };
}
