import { useEffect, useRef, useState } from "react";
import { startPlaying } from "./startPlaying.js";

// 재생 버튼의 상태를 갖고, 빠르기가 바뀔 때마다 재생을 새로 시작한다. 시간을 세는 일은 startPlaying.js가 한다
export function usePlayback({ act, total, setNow, say }, music) {
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1); // 고른 빠르기. 멈춰도 남아서 다음 재생에 쓴다
  const speed = playing ? rate : 0; // 지금 가는 빠르기. 0은 멈춤
  const playFrom = useRef(0); // 재생을 시작할 "지금"
  const player = useRef(null);
  const itemsNow = useRef(null);
  itemsNow.current = act.items;

  useEffect(() => {
    if (speed === 0) return;
    player.current = startPlaying({ from: playFrom.current, speed, total, items: () => itemsNow.current, music, setNow, onEnd: () => setPlaying(false), say });
    return () => player.current.stop();
  }, [speed]);

  return {
    speed,
    rate,
    play(from) {
      playFrom.current = from;
      setPlaying(true);
    },
    // now: 재생하던 중이면 여기서부터 새 빠르기로 이어 간다
    changeRate(newRate, now) {
      playFrom.current = now;
      setRate(newRate);
    },
    pause: () => setPlaying(false),
    jump: (t) => player.current.jump(t), // 재생하던 중에만 쓴다. 거기서부터 이어서 재생한다
  };
}
