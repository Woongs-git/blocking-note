// AI의 계산은 몇 초 걸려서, 화면이 멈추지 않게 무대 뒤(Web Worker)에서 한다. 대본은 이 컴퓨터 밖으로 나가지 않는다
import { chancesOf, readModels } from "../model/script/lineModel.js";
import { linesFor, vote } from "../model/script/review.js";

// 모델 파일은 GitHub에 없어서, 없는 컴퓨터도 있다. 그러면 null
async function load() {
  const [shape, numbers] = await Promise.all(["review.json", "review.bin"].map((name) => fetch(`${import.meta.env.BASE_URL}ai/${name}`)));
  if (!shape.ok || !numbers.ok || !shape.headers.get("content-type")?.includes("json")) return null; // 개발 서버는 없는 파일 대신 첫 화면을 준다
  return readModels(await shape.json(), new Float32Array(await numbers.arrayBuffer()));
}

const loading = load();
loading.catch(() => {}); // 실패는 아래에서 알린다
let latest = null; // 마지막 부탁의 이름표
const breathe = () => new Promise((done) => setTimeout(done)); // 그사이 새로 온 부탁을 받는다

self.onmessage = async ({ data: { id, text, known, added } }) => {
  latest = id;
  try {
    const models = await loading;
    if (!models) return self.postMessage({ id, state: "off" });
    const lines = linesFor(text, known, added);
    const all = [];
    for (const model of models) {
      await breathe();
      if (latest !== id) return; // 글이 또 바뀌었다
      all.push(chancesOf(model, lines));
    }
    self.postMessage({ id, state: "done", lines, chances: vote(all) });
  } catch {
    self.postMessage({ id, state: "failed" });
  }
};
