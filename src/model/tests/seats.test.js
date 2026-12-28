import { expect, test } from "vitest";
import { HALL_DEPTH, ROWS, ROW_GAP, SEAT, aisleX, backWallY, seatRows, wallX } from "../stage/seats.js";

const HALF = 375;
const rows = seatRows(HALF);

test("객석은 센터를 기준으로 좌우가 같고, 뒤로 갈수록 넓어진다", () => {
  expect(rows).toHaveLength(ROWS);
  for (const row of rows) {
    const xs = row.map((seat) => seat.x);
    expect(xs.map((x) => -x + 0).reverse()).toEqual(xs);
  }
  expect(rows.at(-1).length).toBeGreaterThan(rows[0].length);
});

test("좌석은 서로 겹치지 않고, 줄마다 같은 자리에 통로가 두 개 있다", () => {
  for (const row of rows) {
    const gaps = row.slice(1).map((seat, i) => seat.x - row[i].x);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(SEAT);
    expect(gaps.filter((gap) => gap > SEAT * 1.5)).toHaveLength(2);
    expect(row.every((seat) => Math.abs(Math.abs(seat.x) - aisleX(HALF)) >= SEAT)).toBe(true);
  }
});

test("모든 좌석이 무대 끝과 옆벽, 뒷벽 안에 있다", () => {
  for (const { x, y } of rows.flat()) {
    expect(y).toBeGreaterThan(10);
    expect(Math.abs(x) + SEAT / 2).toBeLessThan(wallX(HALF, y));
    expect(y + ROW_GAP).toBeLessThan(backWallY(HALF, x));
  }
});

test("뒷벽은 가운데가 가장 깊고 양 끝에서 옆벽과 만난다", () => {
  expect(backWallY(HALF, wallX(HALF, HALL_DEPTH))).toBeCloseTo(HALL_DEPTH);
  expect(backWallY(HALF, 0)).toBeGreaterThan(HALL_DEPTH);
});

test("아주 좁은 무대에서도 좌석이 나온다", () => {
  expect(seatRows(90)[0].length).toBeGreaterThan(0);
});
