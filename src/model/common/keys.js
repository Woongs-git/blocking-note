// 한글은 글자를 조합하는 중에도 Enter가 들어온다. 사파리는 조합이 끝난 직후의 Enter를 229번으로 알려 준다.
export const isEnter = ({ key, isComposing, keyCode }) => key === "Enter" && !isComposing && keyCode !== 229;

// 글자를 적는 칸인지. 체크 칸에 커서가 있을 때는 되돌리기 같은 단축키가 그대로 들어야 한다
const NOT_TEXT = ["checkbox", "radio", "file", "button", "submit", "range"];
export const isTextField = ({ tagName, type }) => tagName === "TEXTAREA" || (tagName === "INPUT" && !NOT_TEXT.includes(type));

// ⌘Z를 앱 대신 이 칸의 글자에 써야 하는지. 글을 다 지웠어도 원래 글(saved)이 있었으면 글자를 되돌린다
export const hasOwnUndo = ({ value, defaultValue, dataset }) => Boolean(value || defaultValue || dataset.saved);

// 맥의 ⌘(metaKey)와 윈도우의 Ctrl(ctrlKey)은 하는 일이 같다
export const isCommand = (e) => e.metaKey || e.ctrlKey;

// 화면에 적을 키 이름
export const keyNames = (userAgent) => (/Mac/.test(userAgent) ? { command: "⌘", undo: "⌘Z", save: "⌘S", copy: "⌘C", paste: "⌘V" } : { command: "Ctrl", undo: "Ctrl+Z", save: "Ctrl+S", copy: "Ctrl+C", paste: "Ctrl+V" });
