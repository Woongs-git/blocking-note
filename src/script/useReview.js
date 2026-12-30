import { useEffect, useRef, useState } from "react";

const PAUSE = 400; // 글자를 칠 때마다 읽지 않고, 이만큼(밀리초) 멈추면 읽는다

// 대본의 글을 AI에게 읽힌다. state: "off"(모델이 없거나 글이 없음), "reading", "done"(lines와 chances가 있음), "failed"
export function useReview(text, known) {
  const worker = useRef(null);
  const [result, setResult] = useState({ text: null, state: "reading" });

  useEffect(() => {
    const made = new Worker(new URL("./review.worker.js", import.meta.url), { type: "module" });
    made.onmessage = ({ data }) => setResult(data);
    made.onerror = () => setResult({ text: null, state: "failed" });
    worker.current = made;
    return () => made.terminate();
  }, []);

  useEffect(() => {
    if (!text.trim()) return;
    const timer = setTimeout(() => worker.current.postMessage({ text, known }), PAUSE);
    return () => clearTimeout(timer);
  }, [text]);

  if (!text.trim()) return { state: "off" };
  // 모델이 없거나 일꾼이 멈췄으면 글을 고쳐도 마찬가지다
  return result.text === text || result.state === "off" || result.text === null ? result : { state: "reading" };
}
