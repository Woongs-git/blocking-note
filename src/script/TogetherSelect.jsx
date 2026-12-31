// 한 대사를 함께 하는 사람을 넣거나 빼는 고르기 칸. names: 지금 하는 사람들, speakers: 고를 수 있는 사람 모두
export default function TogetherSelect({ label, title, names, speakers, onChange }) {
  const others = speakers.filter((name) => !names.includes(name));

  function choose(value) {
    const name = value.slice(1);
    onChange(value[0] === "+" ? [...names, name] : names.filter((one) => one !== name));
  }

  return (
    <select className="together" aria-label={label} value="" onChange={(e) => choose(e.target.value)}>
      <option value="" disabled>{title}</option>
      {others.map((name) => <option key={name} value={`+${name}`}>+ {name}</option>)}
      {names.length > 1 && names.map((name) => <option key={name} value={`-${name}`}>− {name} 빼기</option>)}
    </select>
  );
}
