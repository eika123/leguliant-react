import "./loader-icon.css";

/** Renders a CSS-animated circular loading spinner. */
export function LoaderIcon() {
  return (
    <div className="loader-wheel-container">
      <div className="circle loader" />
    </div>
  );
}

export default LoaderIcon;
