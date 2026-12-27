// 화면 색. 색 묶음은 styles.css 맨 위에 있다
const KEY = "blocking-note-theme";
export const THEMES = { backstage: "백스테이지", studio: "연습실" };

export function readTheme(storage) {
  try {
    const saved = storage.getItem(KEY);
    return Object.hasOwn(THEMES, saved) ? saved : "backstage";
  } catch {
    return "backstage"; // 저장소를 쓸 수 없는 브라우저
  }
}

export function saveTheme(storage, theme) {
  try {
    storage.setItem(KEY, theme);
  } catch {
    // 기억하지 못할 뿐, 지금 화면의 색은 바뀐다
  }
}
