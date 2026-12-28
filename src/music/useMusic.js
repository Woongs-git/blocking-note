import { useEffect, useRef, useState } from "react";
import { endOf } from "../model/flow/flow.js";
import { secondsAt, timeAtSecond } from "../model/flow/flow.js";
import { fileOf, fileSecond, isRightFile, songAt } from "../model/music/songs.js";
import { musicLength, readMusic, readWave, receiveMusic } from "./musicStore.js";

const AGAIN = 30_000; // 밀리초. 못 받은 음악을 다시 받아 보는 사이

// 지금 장의 노래들을 틀고 멈추는 곳. songs: 노래 막대들. 이 컴퓨터에 없는 파일은 서버에서 받는다
// sounds[노래 id] = { status: "loading" | "receiving"(서버에서 받는 중) | "ready" | "missing"(서버에도 파일이 없거나 다른 파일) | "unreached"(받지 못함), wave: 파형(읽는 중이거나 못 읽었으면 없다) }
// muted면 소리만 끈다. 노래는 속으로 계속 흘러서, 움직임의 빠르기가 그대로고 다시 켜면 그 자리의 소리가 난다
export function useMusic(userId, songs, muted) {
  const [sounds, setSounds] = useState({});
  const players = useRef(new Map()); // 노래 id → { file(파일의 이름표), audio, loaded(이 컴퓨터에서 파일을 꺼내는 일), status, url }
  const current = useRef(null); // 지금 튼 노래의 id
  const turn = useRef(0); // 틀거나 멈춘 횟수. 파일을 기다리는 사이에 멈췄으면 뒤늦게 틀지 않는다
  const latest = useRef(null);
  latest.current = { songs, muted };

  function load({ id, file }) {
    const player = { file, audio: new Audio(), url: null };
    const note = (changes) => {
      Object.assign(player, changes.status && { status: changes.status });
      if (players.current.get(id) === player) setSounds((all) => ({ ...all, [id]: { ...all[id], ...changes } }));
    };
    player.audio.muted = latest.current.muted;
    players.current.set(id, player);
    note({ status: "loading" });
    const use = (file) => {
      if (players.current.get(id) !== player || player.url) return; // 그사이 노래를 뺐거나 다른 장으로 갔다
      player.url = URL.createObjectURL(file);
      player.audio.src = player.url;
      note({ status: "ready" });
      musicLength(file).then((seconds) => { player.seconds = seconds; note({ seconds }); }, () => {}); // 길이를 못 재면 맞는 파일로 본다
      readWave(file).then((wave) => note({ wave }), () => {}); // 재생은 파형을 기다리지 않는다
    };
    // 서버에도 없던 것은 조용히 다시 알아본다. 다른 컴퓨터가 아직 올리는 중일 수 있다
    player.receive = () => {
      if (player.status !== "missing") note({ status: "receiving" });
      receiveMusic(userId, file).then((found) => (found ? use(found) : note({ status: "missing" })), () => note({ status: "unreached" }));
    };
    // 재생은 여기까지만 기다린다. 서버에서 받는 동안에는 음악 없이 움직임만 재생한다
    player.loaded = readMusic(file).catch(() => null).then((found) => (found ? use(found) : player.receive()));
  }

  function unload(id) {
    const { audio, url } = players.current.get(id);
    players.current.delete(id);
    audio.pause();
    if (url) URL.revokeObjectURL(url);
  }

  // 없어진 파일을 다시 골랐거나, 못 받은 파일을 다시 받는다. 그 파일을 쓰는 노래들을 새로 읽는다
  function reload(file) {
    const again = [...players.current].filter(([, player]) => player.file === file).map(([id]) => ({ id, file }));
    for (const song of again) {
      unload(song.id);
      load(song);
    }
  }

  // 노래가 들어오거나 나갈 때만. 막대를 옮기기만 하면 다시 읽지 않는다
  const ids = songs.map((song) => `${song.id} ${fileOf(song)}`).sort().join();
  useEffect(() => {
    const wanted = latest.current.songs.map((song) => ({ id: song.id, file: fileOf(song) }));
    [...players.current].filter(([id, { file }]) => !wanted.some((w) => w.id === id && w.file === file)).forEach(([id]) => unload(id));
    wanted.filter(({ id }) => !players.current.has(id)).forEach(load);
  }, [ids]);
  useEffect(() => {
    const again = () => [...players.current.values()].filter((p) => p.status === "missing" || p.status === "unreached").forEach((p) => p.receive());
    const timer = setInterval(again, AGAIN);
    window.addEventListener("online", again);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", again);
      [...players.current.keys()].forEach(unload);
    };
  }, []);

  useEffect(() => {
    for (const { audio } of players.current.values()) audio.muted = muted;
  }, [muted]);

  function stop() {
    turn.current += 1;
    players.current.get(current.current)?.audio.pause();
    current.current = null;
  }

  const isWrong = (song, seconds) => seconds !== undefined && !isRightFile(song, seconds);
  const shown = Object.fromEntries(songs.filter((s) => sounds[s.id]).map((s) => [s.id, isWrong(s, sounds[s.id].seconds) ? { status: "missing" } : sounds[s.id]]));

  // 막대의 때(t)에 나올 노래를 그 자리부터 튼다. 소리가 나기 시작하면 끝난다. 그때 노래가 없으면 아무것도 틀지 않는다
  async function play(t, rate) {
    stop();
    const mine = turn.current;
    const song = songAt(latest.current.songs, t);
    const player = song && players.current.get(song.id);
    if (!player) return;
    await player.loaded;
    if (mine !== turn.current || !player.url || isWrong(song, player.seconds) || secondsAt(endOf(song) - t) <= 0.05) return;
    current.current = song.id;
    player.audio.currentTime = Math.max(0, fileSecond(song, t));
    player.audio.playbackRate = rate; // 빠르기만 바뀌고 음 높이는 그대로다
    await player.audio.play();
  }

  // 지금 들리는 소리가 막대의 어느 때인지. 소리가 안 나면 null
  function heard() {
    const audio = players.current.get(current.current)?.audio;
    const song = latest.current.songs.find((s) => s.id === current.current);
    return audio && song && !audio.paused && !audio.ended && !audio.seeking ? song.t + timeAtSecond(audio.currentTime - fileSecond(song, song.t)) : null;
  }

  return { sounds: shown, play, stop, heard, reload };
}
