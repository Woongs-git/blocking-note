// 막대에 마우스를 올리면 나오는 설명. 위는 누구의 무엇인지, 줄 아래는 쓰는 방법이다
// 브라우저의 기본 도움말(title)은 글자 모양을 바꿀 수 없어서 대사와 설명이 구분되지 않는다
export default function BarTip({ name, color, text, isLine, spot }) {
  const parts = text.split(/([(（][^)）]*[)）])/); // 대사 속의 (웃으며)는 흐리게. 홀수 번째가 괄호다
  return (
    <div className="bar-tip" style={{ left: spot.left, bottom: spot.bottom }}>
      <b><i className="color-dot" style={{ background: color }} />{name}</b>
      <p>{parts.map((part, i) => (i % 2 ? <em key={i}>{part}</em> : part))}</p>
      <ul>
        <li>끌면 옮겨져요{isLine && ". 위아래로 끌면 다른 줄로 가요"}</li>
        <li>오른쪽 끝을 끌면 길이가 바뀌어요</li>
        <li>Shift를 누른 채 끌면 여러 개를 함께 잡아요</li>
      </ul>
    </div>
  );
}
