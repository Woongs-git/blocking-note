import { useEffect, useRef } from "react";
import { beatsIn } from "../model/music/metronome.js";
import { fileSecond, songAt } from "../model/music/songs.js";

const LOOK = 25; // 이만큼(밀리초)마다 다음 박을 살핀다
const AHEAD = 0.1; // 초. 화면이 잠깐 바빠도 박자가 흔들리지 않게, 이만큼 먼저 소리를 예약한다
const LATE = 0.05; // 초. 소리가 나기 시작한 것을 이만큼 늦게 알아도 그 박을 울린다

// strong: 마디의 첫 박. 더 높고 크게 울린다
function click(ctx, at, strong) {
  const sound = ctx.createOscillator();
  const volume = ctx.createGain();
  sound.frequency.value = strong ? 1800 : 1100;
  volume.gain.setValueAtTime(strong ? 0.5 : 0.3, at);
  volume.gain.exponentialRampToValueAtTime(0.001, at + 0.05); // 짧게 줄어들어 "딱"으로 들린다
  sound.connect(volume).connect(ctx.destination);
  sound.start(at);
  sound.stop(at + 0.05);
}

// 음악이 나오는 동안 노래의 빠르기로 "딱, 딱" 울린다. speed: 재생 빠르기(0은 멈춤). heard: 지금 들리는 소리의 때
// 시계가 아니라 들리는 소리를 따라가서, 절반 빠르기로 틀거나 다른 곳으로 넘겨도 노래와 어긋나지 않는다
export function useMetronome(on, speed, songs, heard) {
  const latest = useRef(null);
  latest.current = { songs, heard };
  const speaker = useRef(null);
  useEffect(() => () => speaker.current?.close(), []);

  useEffect(() => {
    if (!on || speed === 0) return;
    const ctx = (speaker.current ??= new AudioContext()); // 켤 때마다 새로 만들면 첫 박이 늦는다
    let planned = null; // 파일의 몇 초까지 예약했는지
    const timer = setInterval(() => {
      const t = latest.current.heard();
      const song = t !== null && songAt(latest.current.songs, t);
      if (!song || ctx.state !== "running") return;
      const now = fileSecond(song, t);
      const until = now + AHEAD * speed;
      const isNext = planned !== null && planned >= now - LATE && planned <= until + LATE;
      const beats = beatsIn(song, isNext ? planned : Math.max(fileSecond(song, song.t), now - LATE), until); // 처음이거나 다른 곳으로 넘겼으면 지금부터
      beats.forEach(({ at, strong }) => click(ctx, ctx.currentTime + Math.max(0, at - now) / speed, strong));
      planned = isNext ? Math.max(planned, until) : until;
    }, LOOK);
    return () => clearInterval(timer);
  }, [on, speed]);
}
