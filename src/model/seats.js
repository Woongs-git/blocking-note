// 극장 안(객석)의 자리. 가운데 무대 끝이 (0, 0)이고 y는 객석 뒤쪽으로 커진다. half는 무대 폭의 절반
// 크기는 미터가 아니라 그림의 칸이다. 진짜 크기로 그리면 무대 앞의 빈자리에 한 줄도 다 들어가지 않는다
export const SEAT = 26; // 좌석 하나의 폭
export const ROW_GAP = 26;
export const ROWS = 10;
const FIRST_ROW = 42; // "다운 (객석 쪽)" 글자 밑에서 시작한다
const CURVE = 16; // 줄의 양 끝이 무대 쪽으로 휜 만큼
const WIDER = 14; // 한 줄 뒤로 갈 때마다 한쪽이 넓어지는 만큼
const BACK_CURVE = 15; // 뒷벽 가운데가 더 들어간 만큼
export const HALL_DEPTH = FIRST_ROW + ROWS * ROW_GAP + 30;

const middleCount = (half) => Math.max(1, Math.floor(half / SEAT) - 1); // 가운데 구역이 무대 폭의 절반쯤
export const aisleX = (half) => ((middleCount(half) + 1) * SEAT) / 2; // 통로의 한가운데
export const wallX = (half, y) => half + 40 + (WIDER / ROW_GAP) * y; // 옆벽. 뒤로 갈수록 벌어진다
export const backWallY = (half, x) => HALL_DEPTH + BACK_CURVE * (1 - (x / wallX(half, HALL_DEPTH)) ** 2);

export function seatRows(half) {
  const middle = middleCount(half);
  const inner = aisleX(half) + SEAT / 2;
  const center = Array.from({ length: middle }, (_, i) => (i - (middle - 1) / 2) * SEAT);
  return Array.from({ length: ROWS }, (_, row) => {
    const side = Math.max(1, Math.floor((half + WIDER * row - inner) / SEAT));
    const right = Array.from({ length: side }, (_, i) => inner + (i + 0.5) * SEAT);
    const xs = [...right.map((x) => -x).reverse(), ...center, ...right];
    return xs.map((x) => ({ x, y: rowY(half, row, x) }));
  });
}
export const rowY = (half, row, x) => FIRST_ROW + row * ROW_GAP - CURVE * (x / half) ** 2;
