import { keyNames } from "../model/common/keys.js";

// 이 컴퓨터에서 쓰는 키 이름. 맥은 ⌘, 윈도우는 Ctrl
export const KEYS = keyNames(navigator.userAgent);

export const PLACE_GUIDE = `${KEYS.command}+끌기: 시작 자리 이동`;
