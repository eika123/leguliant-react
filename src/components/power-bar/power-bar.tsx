

import "./power-bar.css";




export function PowerBar({ power }: { power: number }) {
  return (

    <div
        className="bar-vertical power-bar-loader-vertical"
        style={{ "--power": power } as React.CSSProperties}
    />
  );
}

export default PowerBar;