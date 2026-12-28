// 막대에 마우스를 올리면 나오는 설명. 위는 누구의 무엇인지, 줄 아래는 쓰는 방법이다
// 브라우저의 기본 도움말(title)은 글자 모양을 바꿀 수 없어서 대사와 설명이 구분되지 않는다
export default function BarTip({ name, color, text, isLine, spot }) {
  const parts = text.split(/([(（][^)）]*[)）])/); // 대사 속의 (웃으며)는 흐리게. 홀수 번째가 괄호다
  return (
    <div className="bar-tip" style={{ left: spot.left, bottom: spot.bottom }}>
      <b><i className="color-dot" style={{ background: color }} />{name}</b>
      <p>{parts.map((part, i) => (i % 2 ? <em key={i}>{part}</em> : part))}</p>
      <ul>
        <li>끌기: 이동{isLine && " (위아래: 다른 줄로)"}</li>
        <li>오른쪽 끝 끌기: 길이 조절</li>
        <li><kbd>Shift</kbd>+끌기: 여러 개 선택</li>
        <li>선택 후 <kbd>Shift</kbd>+<kbd>←</kbd> <kbd>→</kbd>: 조금씩 이동</li>
        <li>선택 후 <kbd>Delete</kbd>: 삭제</li>
      </ul>
    </div>
  );
}
