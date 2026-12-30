// 학습한 모델로 줄마다 대사, 지문, 음향·조명일 확률을 낸다. ai/script_review/model.py와 같은 계산이다
// 모델은 글자를 양쪽에서 읽어(LSTM) 줄의 뜻을 만들고, 그 뜻들을 다시 양쪽에서 읽어 셋 중 하나를 고른다

const LONGEST = 120; // 한 줄에서 읽는 글자 수. 학습할 때와 같다
const SIGNS = 2; // 이름이 적혀 있나, 앞에 빈 줄이 있었나
const KINDS = 3;

// header: { models: [{ chars, charDim, hidden }] }, numbers: 모든 모델의 숫자를 이어 붙인 것(ai/export_app.py의 차례)
export function readModels(header, numbers) {
  let at = 0;
  const take = (count) => numbers.subarray(at, (at += count));
  const lstm = (inputs, hidden) => ({ inputs, hidden, fromInput: take(4 * hidden * inputs), fromBefore: take(4 * hidden * hidden), bias: take(4 * hidden) });

  const models = header.models.map(({ chars, charDim, hidden }) => {
    const letters = [...chars];
    const embed = take((letters.length + 2) * charDim);
    const [charsOn, charsBack] = [lstm(charDim, hidden), lstm(charDim, hidden)];
    const [linesOn, linesBack] = [lstm(hidden * 2 + SIGNS, hidden), lstm(hidden * 2 + SIGNS, hidden)];
    const answer = { inputs: hidden * 2, weight: take(KINDS * hidden * 2), bias: take(KINDS) };
    const number = new Map(letters.map((char, i) => [char, i + 2])); // 0은 빈칸, 1은 처음 보는 글자
    return { hidden, charDim, embed, number, charsOn, charsBack, linesOn, linesBack, answer, pushes: new Map(), meanings: new Map() };
  });
  if (at !== numbers.length) throw new Error("모델 파일의 모양과 숫자의 개수가 다름");
  return models;
}

// 표(weight)의 한 줄(row)과 x를 짝지어 곱해서 모두 더한다. 네 개씩 하는 것은 빠르게 하려는 것이다
function dot(weight, row, x) {
  const size = x.length;
  const start = row * size;
  let a = 0;
  let b = 0;
  let c = 0;
  let d = 0;
  let i = 0;
  for (; i + 3 < size; i += 4) {
    a += weight[start + i] * x[i];
    b += weight[start + i + 1] * x[i + 1];
    c += weight[start + i + 2] * x[i + 2];
    d += weight[start + i + 3] * x[i + 3];
  }
  for (; i < size; i += 1) a += weight[start + i] * x[i];
  return a + b + c + d;
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

// 새로 들어온 것(x)이 네 개의 문을 미는 힘. 앞의 기억과 상관없어서 미리 셈할 수 있다
const pushOf = ({ hidden, fromInput, bias }, x) => Float32Array.from({ length: 4 * hidden }, (_, row) => dot(fromInput, row, x) + bias[row]);

// 차례대로 읽으며 그때그때의 생각(hidden개의 숫자)을 남긴다. isBack이면 뒤에서부터 읽는다
function read({ hidden, fromBefore }, pushes, isBack) {
  const memory = new Float32Array(hidden); // 길게 가져가는 기억
  let thought = new Float32Array(hidden); // 바로 앞까지 읽은 생각
  const thoughts = new Array(pushes.length);
  for (let step = 0; step < pushes.length; step += 1) {
    const at = isBack ? pushes.length - 1 - step : step;
    const push = pushes[at];
    const next = new Float32Array(hidden);
    for (let i = 0; i < hidden; i += 1) {
      const gate = (n) => push[n * hidden + i] + dot(fromBefore, n * hidden + i, thought);
      const accept = sigmoid(gate(0)); // 새것을 얼마나 받아들일까
      const keep = sigmoid(gate(1)); // 앞의 기억을 얼마나 남길까
      const fresh = Math.tanh(gate(2)); // 새로 들어온 내용
      const speak = sigmoid(gate(3)); // 기억에서 얼마나 꺼내 말할까
      memory[i] = keep * memory[i] + accept * fresh;
      next[i] = speak * Math.tanh(memory[i]);
    }
    thought = next;
    thoughts[at] = next;
  }
  return thoughts;
}

// 글 한 줄 → 줄의 뜻. 같은 글은 뜻도 같아서 기억해 두고, 글을 고치면 고친 줄만 다시 읽는다
function meaningOf(model, text) {
  if (model.meanings.has(text)) return model.meanings.get(text);
  const { hidden, charDim, embed, number, charsOn, charsBack, pushes } = model;
  const codes = [...text].slice(0, LONGEST).map((char) => number.get(char) ?? 1);
  if (codes.length === 0) codes.push(0);
  const pushed = codes.map((code) => {
    if (!pushes.has(code)) {
      const x = embed.subarray(code * charDim, (code + 1) * charDim);
      pushes.set(code, [pushOf(charsOn, x), pushOf(charsBack, x)]);
    }
    return pushes.get(code);
  });
  const meaning = new Float32Array(hidden * 2).fill(-Infinity);
  [read(charsOn, pushed.map(([on]) => on), false), read(charsBack, pushed.map(([, back]) => back), true)].forEach((thoughts, side) => {
    for (const thought of thoughts) {
      for (let i = 0; i < hidden; i += 1) meaning[side * hidden + i] = Math.max(meaning[side * hidden + i], thought[i]); // 가장 눈에 띄는 특징만 남긴다
    }
  });
  model.meanings.set(text, meaning);
  return meaning;
}

function softmax(scores) {
  const top = Math.max(...scores);
  const powers = scores.map((score) => Math.exp(score - top));
  const sum = powers.reduce((a, b) => a + b);
  return powers.map((power) => power / sum);
}

// lines: [{ text, name, gap }] → 줄마다 [대사, 지문, 음향·조명]의 확률
export function chancesOf(model, lines) {
  const { linesOn, linesBack, answer } = model;
  const inputs = lines.map(({ text, name, gap }) => Float32Array.from([...meaningOf(model, text), name ? 1 : 0, gap ? 1 : 0]));
  const on = read(linesOn, inputs.map((x) => pushOf(linesOn, x)), false);
  const back = read(linesBack, inputs.map((x) => pushOf(linesBack, x)), true);
  return lines.map((_, i) => {
    const both = Float32Array.from([...on[i], ...back[i]]);
    return softmax(Array.from(answer.bias, (bias, kind) => dot(answer.weight, kind, both) + bias));
  });
}
