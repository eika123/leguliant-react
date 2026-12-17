import "./power-bar.css";

export function PowerBar({
  power,
  orientation,
}: {
  power: number;
  orientation?: "vertical" | "horizontal";
}) {
  const className =
    orientation == "vertical"
      ? "bar-vertical power-bar-loader-vertical"
      : "bar-horizontal power-bar-loader-horizontal";
  return (
    <div
      className={className}
      style={{ "--power": power } as React.CSSProperties}
    />
  );
}

export default PowerBar;
