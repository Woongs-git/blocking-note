// 한글은 글자를 조합하는 중에도 Enter가 들어온다. 사파리는 조합이 끝난 직후의 Enter를 229번으로 알려 준다.
export const isEnter = ({ key, isComposing, keyCode }) => key === "Enter" && !isComposing && keyCode !== 229;

// 글자를 적는 칸인지. 체크 칸에 커서가 있을 때는 되돌리기 같은 단축키가 그대로 들어야 한다
const NOT_TEXT = ["checkbox", "radio", "file", "button", "submit", "range"];
export const isTextField = ({ tagName, type }) => tagName === "TEXTAREA" || (tagName === "INPUT" && !NOT_TEXT.includes(type));

// 화면에 적을 키 이름. 맥의 ⌥(Option)와 윈도우의 Alt는 같은 키(e.altKey)이고 이름만 다르다
export const keyNames = (userAgent) => (/Mac/.test(userAgent) ? { alt: "⌥", undo: "⌘Z" } : { alt: "Alt", undo: "Ctrl+Z" });
