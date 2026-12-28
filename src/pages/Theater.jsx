// 객석에서 바라본 닫힌 막. opening이면 막이 양옆으로 열리고, 액자가 다가오며 뒤의 화면이 나온다
// 모양과 움직임은 styles.css의 "극장"에 있다. onOpened: 다 열렸을 때
export default function Theater({ opening, onOpened, children }) {
  return (
    <div className={opening ? "theater opening" : "theater"} inert={opening} onAnimationEnd={(e) => e.target === e.currentTarget && onOpened()}>
      <div className="arch" aria-hidden="true">
        <i className="drape" />
        <i className="drape right" />
        <svg className="valance">
          <defs>
            <pattern id="swag" x="50%" width="190" height="80" patternUnits="userSpaceOnUse">
              <path className="cloth" d="M0 0H190V34Q95 96 0 34Z" />
              <path className="fold" d="M14 0Q95 62 176 0M38 0Q95 36 152 0" />
              <path className="fringe" d="M0 34Q95 96 190 34" />
            </pattern>
          </defs>
          <rect width="100%" height="80" fill="url(#swag)" />
        </svg>
        <i className="light" />
      </div>
      <svg className="audience" aria-hidden="true">
        <defs>
          {/* 뒤에서 본 의자 등받이. 가까운 줄일수록 크다 */}
          {[[56, 0], [72, 30], [92, 10]].map(([width, shift], row) => (
            <pattern key={width} id={`seats${row}`} width={width} height="200" x={shift} patternUnits="userSpaceOnUse" patternTransform={`translate(0 ${row * 38 + 14})`}>
              <rect className="seat" x="3" y="2" width={width - 6} height="198" rx={width / 5} />
              <path className="rim" d={`M${width * 0.2} 7H${width * 0.8}`} />
            </pattern>
          ))}
        </defs>
        {[0, 1, 2].map((row) => <rect key={row} y={row * 38 + 14} width="100%" height="200" fill={`url(#seats${row})`} />)}
      </svg>
      {children}
    </div>
  );
}
