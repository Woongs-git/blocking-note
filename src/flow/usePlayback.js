import { useEffect, useRef, useState } from "react";
import { startPlaying } from "./startPlaying.js";

// 재생 버튼의 상태를 갖고, 빠르기가 바뀔 때마다 재생을 새로 시작한다. 시간을 세는 일은 startPlaying.js가 한다
export function usePlayback({ act, total, setNow, say }, music) {
  const [speed, setSpeed] = useState(0); // 0 멈춤, 0.5 절반 빠르기, 1 재생, 2~4 빠르게 앞으로, -2~-4 빠르게 뒤로
  const playFrom = useRef(0); // 재생을 시작할 "지금"
  const player = useRef(null);
  const itemsNow = useRef(null);
  itemsNow.current = act.items;

  useEffect(() => {
    if (speed === 0) return;
    player.current = startPlaying({ from: playFrom.current, speed, total, items: () => itemsNow.current, music, setNow, onEnd: () => setSpeed(0), say });
    return () => player.current.stop();
  }, [speed]);

  return {
    speed,
    play(from, newSpeed) {
      playFrom.current = from;
      setSpeed(newSpeed);
    },
    pause: () => setSpeed(0),
    jump: (t) => player.current.jump(t), // 재생하던 중에만 쓴다. 거기서부터 이어서 재생한다
  };
}
