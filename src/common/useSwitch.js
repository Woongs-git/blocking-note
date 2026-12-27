import { useState } from "react";
import { settings } from "./browserStorage.js";

// 켜고 끄는 화면 설정 하나. 다음에 열어도 그대로다. start: 한 번도 누르지 않았을 때 켜져 있는지
export function useSwitch(key, start = true) {
  const [on, setOn] = useState(() => (settings.read(key) ?? (start ? "on" : "off")) === "on");
  function toggle() {
    settings.save(key, on ? "off" : "on");
    setOn(!on);
  }
  return [on, toggle];
}
