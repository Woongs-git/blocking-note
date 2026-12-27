// 음악 파일을 브라우저 안의 큰 창고(IndexedDB)에 넣고 꺼낸다. localStorage는 5MB쯤이라 노래 한 곡도 넣기 어렵다
import { loudness } from "../model/wave.js";

const DB = "blocking-note-music";
const FILES = "files";

const done = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

// mode: "readonly" | "readwrite". fn은 파일 칸을 받아 할 일을 부탁한다
async function withFiles(mode, fn) {
  const opening = indexedDB.open(DB, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(FILES);
  const db = await done(opening);
  try {
    const work = db.transaction(FILES, mode);
    const result = await done(fn(work.objectStore(FILES)));
    if (mode === "readwrite") {
      // 넣으라는 부탁이 받아들여진 것과 끝까지 저장된 것은 다르다
      await new Promise((resolve, reject) => {
        work.oncomplete = resolve;
        work.onabort = () => reject(work.error);
      });
    }
    return result;
  } finally {
    db.close();
  }
}

export const readMusic = (id) => withFiles("readonly", (files) => files.get(id)); // 없으면 undefined
export const saveMusic = (id, file) => withFiles("readwrite", (files) => files.put(file, id));

// 파일의 소리를 숫자로 풀어서 파형을 만든다. 그림에는 좋은 음질이 필요 없어서 1초에 8000개로 줄여 읽는다
const RATE = 8000;
export async function readWave(file) {
  const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer());
  const channels = Array.from({ length: sound.numberOfChannels }, (_, i) => sound.getChannelData(i));
  return loudness(channels, sound.sampleRate);
}

// 노래가 몇 초인지 잰다. 읽을 수 없는 파일이면 오류
export function musicLength(file) {
  const url = URL.createObjectURL(file);
  const audio = new Audio();
  return new Promise((resolve, reject) => {
    audio.onloadedmetadata = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? resolve(audio.duration) : reject(new Error("length")));
    audio.onerror = () => reject(audio.error);
    audio.src = url;
  }).finally(() => URL.revokeObjectURL(url));
}
