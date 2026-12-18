import "./index.css";

import { Game } from "./components/game-state/game-state";

export function App() {
  return (
    <div className="app">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "1.5rem",
        }}
      >
        <Game width={1280} height={640} />
      </div>
    </div>
  );
}

export default App;
