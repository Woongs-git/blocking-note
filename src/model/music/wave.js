// 노래의 파형. 어디가 크고 조용한지를 숫자로 만들고, 그림의 길로 바꾼다
export const PER_SECOND = 50; // 1초에 몇 번 잴지. 박자가 치는 순간이 보일 만큼 촘촘하게

// channels: 왼쪽, 오른쪽 스피커의 소리. rate: 1초에 든 숫자의 개수. 가장 큰 곳을 1로 맞춘다
export function loudness(channels, rate, perSecond = PER_SECOND) {
  const length = channels[0].length;
  const count = Math.ceil((length / rate) * perSecond);
  const sizes = Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * rate) / perSecond);
    const to = Math.min(length, Math.floor(((i + 1) * rate) / perSecond));
    let sum = 0;
    for (const samples of channels) for (let at = from; at < to; at++) sum += samples[at] ** 2; // 소리는 위아래로 떨려서, 제곱해야 서로 지워지지 않는다
    return Math.sqrt(sum / Math.max(1, to - from));
  });
  const loudest = sizes.reduce((a, b) => Math.max(a, b), 0);
  return sizes.map((size) => (loudest > 0 ? size / loudest : 0));
}

// 가로 한 칸이 한 번 잰 것, 세로는 0부터 2까지(가운데가 1)
export function wavePath(sizes) {
  const y = (value) => +value.toFixed(2);
  const heights = sizes.map(Math.sqrt); // 0.25 → 0.5. 큰 소리는 거의 그대로고 조용한 소리가 많이 커진다
  const top = heights.map((size, i) => `${i} ${y(1 - size)}`);
  const bottom = heights.map((size, i) => `${i} ${y(1 + size)}`).reverse();
  return `M${[...top, ...bottom].join("L")}Z`;
}
