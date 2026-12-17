

import "./power-bar.css";




export function PowerBar({ power }: { power: number }) {
  return (
    <div
      className="bar power-bar-loader"
      style={{ backgroundSize: `${Math.min(1, Math.max(0, power)) * 100}%` }}
    />
  );
}

export default PowerBar;