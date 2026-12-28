import { useState } from "react";
import IconButton from "./IconButton.jsx";
import { storage } from "./browserStorage.js";
import { THEMES, nextTheme, readTheme, saveTheme } from "../model/common/theme.js";

// <html data-theme="studio">처럼 적어 두면 styles.css가 그 색 묶음을 쓴다
export function showTheme(theme) {
  document.documentElement.dataset.theme = theme;
}

// 누를 때마다 대본, 극장, 다크를 차례로 돈다
export default function ThemeButton() {
  const [theme, setTheme] = useState(() => readTheme(storage));
  const next = nextTheme(theme);

  function change() {
    showTheme(next);
    saveTheme(storage, next);
    setTheme(next);
  }

  return <IconButton shape="theme" name={`화면 모드: ${THEMES[theme]}`} hint={`누르면 ${THEMES[next]}`} className="quiet" onClick={change} />;
}
