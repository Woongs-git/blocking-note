import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { storage } from "./common/browserStorage.js";
import { showTheme } from "./common/ThemeButton.jsx";
import { clearUnusedMusic } from "./music/musicStore.js";
import { readTheme } from "./model/common/theme.js";
import "./styles.css";

showTheme(readTheme(storage)); // 화면을 그리기 전에 정해야 다른 색이 번쩍이지 않는다

clearUnusedMusic();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
