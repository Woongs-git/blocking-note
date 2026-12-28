import { fileNameOf, readShowFile, showFileText } from "../model/show/showFile.js";

const BIGGEST = 20_000_000; // 바이트. 공연 파일은 커도 몇 MB라서, 음악이나 영상을 잘못 골랐을 때 읽지 않는다
export const NOT_SHOW_FILE = "블로킹 노트 공연 파일이 아님. ‘블로킹.json’으로 끝나는 파일 선택";

// 공연을 파일로 내려받는다
export function download(show) {
  const url = URL.createObjectURL(new Blob([showFileText(show)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileNameOf(show);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // 바로 없애면 내려받기가 끊길 수 있다
}

// 파일을 고르는 칸(input)에서 고른 파일을 새 공연으로 읽는다. 고르지 않았으면 undefined, 공연 파일이 아니면 null
export async function pickedShow(input, shows) {
  const file = input.files[0];
  input.value = ""; // 같은 파일을 다시 골라도 알아채게
  if (!file) return undefined;
  const text = file.size > BIGGEST ? "" : await file.text().catch(() => "");
  return readShowFile(text, crypto.randomUUID(), shows.map((s) => s.title));
}
