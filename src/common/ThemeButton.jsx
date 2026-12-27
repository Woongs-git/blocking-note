import { useState } from "react";
import IconButton from "./IconButton.jsx";
import { storage } from "./browserStorage.js";
import { THEMES, readTheme, saveTheme } from "../model/theme.js";

// <html data-theme="studio">처럼 적어 두면 styles.css가 그 색 묶음을 쓴다
export function showTheme(theme) {
  document.documentElement.dataset.theme = theme;
}

// 누를 때마다 백스테이지 색과 연습실 색을 오간다
export default function ThemeButton() {
  const [theme, setTheme] = useState(() => readTheme(storage));
  const next = theme === "backstage" ? "studio" : "backstage";

  function change() {
    showTheme(next);
    saveTheme(storage, next);
    setTheme(next);
  }

  return <IconButton shape="theme" name={`화면 색: ${THEMES[theme]}`} hint={`누르면 ${THEMES[next]}`} className="quiet" onClick={change} />;
}
