// 화면 색. 색 묶음은 styles.css 맨 위에 있다
const KEY = "blocking-note-theme";
// 이름표(studio, backstage)는 예전에 고른 색이 이어지게 그대로 둔다
export const THEMES = { studio: "대본", theater: "극장", backstage: "다크" };

export function nextTheme(theme) {
  const names = Object.keys(THEMES);
  return names[(names.indexOf(theme) + 1) % names.length];
}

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
