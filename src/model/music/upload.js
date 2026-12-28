import { fileOf, isSong } from "./songs.js";

// 어느 음악을 서버에 올릴지, 저장 버튼에 무엇을 보일지 정한다. 올리는 일은 useMusicUpload.js가 한다
// here: 이 브라우저에 있는 파일들, there: 서버에 있는 파일들(아직 모르면 null)

export const LARGEST_SONG = 50_000_000; // 바이트. 서버의 music.py와 같은 값

export const filesIn = (show) => [...new Set(show.acts.flatMap((act) => act.items).filter(isSong).map(fileOf))];

export const toUpload = (shows, here, there) =>
  [...new Set(shows.flatMap(filesIn))].filter((id) => here.includes(id) && !there.includes(id));

// 서버의 목록을 다시 받아야 하는지. 이 컴퓨터에 없는 음악도 본다. 그사이 다른 컴퓨터가 올렸을 수 있다
export const isListOld = (shows, there, refused) =>
  there === null || shows.flatMap(filesIn).some((id) => !there.includes(id) && !refused[id]);

// 다시 고른 파일에 원래 이름표를 써도 되는지. 이 컴퓨터에도 서버에도 없다고 확인했을 때만이다(there를 모르면 null)
// 서버는 한 이름표의 파일을 바꾸지 않아서, 있는데 또 쓰면 컴퓨터마다 다른 소리가 난다
export const canReuse = (id, here, there) => !here.includes(id) && there !== null && !there.includes(id);

const TROUBLE = {
  offline: "인터넷 끊김. 저절로 다시 시도",
  server: "서버 오류. 저절로 다시 시도",
};
const REFUSED = {
  big: "50MB가 넘어 이 컴퓨터에만 저장",
  full: "음악 저장 공간 1GB를 다 씀",
  rejected: "서버가 받지 않는 음악",
};

// seen: 이 컴퓨터에 있는지 살펴본 파일들. 방금 넣은 음악은 아직 여기에 없다
// refused: { 파일의 이름표: 거절당한 까닭 }, trouble: 서버와 말하지 못한 까닭
// 음악이 없는 공연이면 null. "missing"은 이 컴퓨터에도 서버에도 파일이 없는 음악이 있는 것이다
export function musicState(show, { seen, here, there, refused, trouble }) {
  const files = filesIn(show);
  if (files.length === 0) return null;
  const left = toUpload([show], here, there ?? []);
  const waiting = there === null || files.some((id) => !seen.includes(id)) || left.some((id) => !refused[id]);
  if (waiting) return trouble ? { state: "local", reason: TROUBLE[trouble] } : { state: "sending", reason: undefined };
  if (left.length > 0) return { state: "local", reason: REFUSED[refused[left[0]]] };
  return { state: files.every((id) => there.includes(id)) ? "saved" : "missing", reason: undefined };
}
