import { LEVEL_LIST, type LevelId } from "../../game/state/levels";
import "./level-menu.css";

export interface LevelMenuProps {
  onSelectLevel: (levelId: LevelId) => void;
}

/** Landing screen allowing the player to choose a campaign level before entering the stage. */
export function LevelMenu({ onSelectLevel }: LevelMenuProps) {
  return (
    <section className="level-menu" aria-label="Level selection">
      <header className="level-menu-header">
        <h1 className="level-menu-title">LEGULIANT</h1>
        <p className="level-menu-subtitle">
          Choose your battleground and defend the realm
        </p>
      </header>

      <div className="level-cards">
        {LEVEL_LIST.map((level) => (
          <button
            key={level.id}
            type="button"
            className="level-card"
            onClick={() => onSelectLevel(level.id)}
          >
            <span className="level-card-badge">{level.subtitle}</span>
            <h2 className="level-card-title">{level.title}</h2>
            <p className="level-card-description">{level.description}</p>
            <span className="level-card-cta">Play Level →</span>
          </button>
        ))}
      </div>

      <p className="level-menu-controls">
        Controls: <strong>Space</strong> draw &amp; shoot ·{" "}
        <strong>Mouse</strong> aim · <strong>J / K</strong> move ·{" "}
        <strong>F</strong> twin blades · <strong>R</strong> restart
      </p>
    </section>
  );
}

export default LevelMenu;
