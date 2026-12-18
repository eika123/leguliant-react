# Agent Customizations

Workspace-specific skills for `leguliant`. Antigravity discovers skills automatically from `.agents/skills/<skill-name>/SKILL.md`.

## Layout

```text
AGENTS.md                               # Always-on readability rules (naming, no magic numbers)
.agents/
└── skills/
    ├── verify-game/SKILL.md           # Run tests, typecheck, and production build
    ├── add-bow-or-equipment/SKILL.md  # Add interchangeable bows / vector bow curves
    └── add-character-layer/SKILL.md   # Extract and animate soldier/archer SVG layers
```

## Adding a Skill

Create `.agents/skills/<skill-name>/SKILL.md` with YAML frontmatter containing lowercase hyphenated `name` and a clear `description` explaining what the skill does and when to use it. Optional subdirectories (`scripts/`, `examples/`, `resources/`, `references/`) can sit alongside `SKILL.md`.
