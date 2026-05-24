# Tank War

A classic Battle City–style tank game built with HTML5 Canvas and vanilla
JavaScript. No build step, no dependencies — just open `index.html`.

![status](https://img.shields.io/badge/status-playable-brightgreen)
![tech](https://img.shields.io/badge/stack-vanilla%20JS-yellow)

## Play

Open `index.html` in any modern browser, or serve the folder with any static
file server.

```bash
# Optional: serve locally
python -m http.server 8080
# then visit http://localhost:8080
```

## Controls

| Action  | Keys                    |
| ------- | ----------------------- |
| Move    | Arrow keys **or** WASD  |
| Fire    | Space                   |
| Pause   | P                       |

## Goal

Destroy all 20 enemy tanks in the stage **and** keep your base (the golden
eagle ★ at the bottom) alive. You have 3 lives. The base is protected by
brick walls — but bricks break, so reinforce your defense by intercepting
enemy fire before it reaches the base.

## Tiles

| Tile  | Behavior                                        |
| ----- | ----------------------------------------------- |
| Brick | Blocks tanks and bullets; destroyed by bullets  |
| Steel | Blocks tanks and bullets; indestructible        |
| Water | Blocks tanks; bullets pass through              |
| Grass | Tanks and bullets pass; hides tanks underneath  |
| Base  | Eagle ★ — game ends if hit                     |

## Project layout

```
index.html   markup + HUD + start overlay
style.css    arcade-themed styling
game.js      game loop, map, AI, collisions, rendering
```

## License

MIT
