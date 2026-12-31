import { useEffect, useRef, useState } from "react";

const PAUSE = 400; // 글자를 칠 때마다 읽지 않고, 이만큼(밀리초) 멈추면 읽는다

// 대본의 글을 AI에게 읽힌다. state: "off"(모델이 없거나 글이 없음), "reading", "done"(lines와 chances가 있음), "failed"
export function useReview(text, known, added) {
  const id = JSON.stringify([text, added]); // 부탁의 이름표. 이름을 추가해도 다시 읽는다
  const worker = useRef(null);
  const [result, setResult] = useState({ id: null, state: "reading" });

  useEffect(() => {
    const made = new Worker(new URL("./review.worker.js", import.meta.url), { type: "module" });
    made.onmessage = ({ data }) => setResult(data);
    made.onerror = () => setResult({ id: null, state: "failed" });
    worker.current = made;
    return () => made.terminate();
  }, []);

  useEffect(() => {
    if (!text.trim()) return;
    const timer = setTimeout(() => worker.current.postMessage({ id, text, known, added }), PAUSE);
    return () => clearTimeout(timer);
  }, [id]);

  if (!text.trim()) return { state: "off" };
  // 모델이 없거나 일꾼이 멈췄으면 글을 고쳐도 마찬가지다
  return result.id === id || result.state === "off" || result.id === null ? result : { state: "reading" };
}
