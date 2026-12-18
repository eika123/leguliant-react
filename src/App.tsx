import "./index.css";

import { useState } from "react";
import LevelMenu from "./components/level-menu/level-menu";
import { Game } from "./game/state/game-state";
import type { LevelId } from "./game/state/levels";

/** Root application component switching between the landing level menu and the active game. */
export function App() {
  const [selectedLevelId, setSelectedLevelId] = useState<LevelId | null>(null);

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
        {selectedLevelId ? (
          <Game
            key={selectedLevelId}
            width={1280}
            height={640}
            levelId={selectedLevelId}
            onExitToMenu={() => setSelectedLevelId(null)}
          />
        ) : (
          <LevelMenu onSelectLevel={setSelectedLevelId} />
        )}
      </div>
    </div>
  );
}

export default App;
