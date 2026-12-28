import { useEffect, useState } from "react";

// 무대만 보기. 전체 화면을 열어 주지 않는 브라우저에서도 창 안에서 무대만 보인다
export function usePresenting() {
  const [presenting, setPresenting] = useState(Boolean(document.fullscreenElement)); // 서버의 것을 받아 화면이 새로 열려도 이어서 본다

  // Esc나 브라우저의 버튼으로 전체 화면을 끝내면 무대만 보기도 끝낸다
  useEffect(() => {
    const update = () => setPresenting(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  function start() {
    setPresenting(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  }

  function stop() {
    setPresenting(false);
    if (document.fullscreenElement) document.exitFullscreen();
  }

  return { presenting, start, stop };
}
