# Spike Protocol

A single-player, browser-based tactical shooter inspired by round-based FPS games
like Valorant — plant the spike, defend it, manage your economy. Pure HTML/CSS/JS,
no build step, no server, no dependencies.

Play it live: **https://ilpopl.github.io/valorant-test/**
(live once GitHub Pages is enabled in the repo's Settings — see Deployment below)

## How to play

You are the lone Attacker versus a squad of Defender bots. Win a round by either:
- Planting the Spike at Site A and defending it until it detonates, or
- Eliminating every Defender.

Defenders win a round by killing you, defusing a planted Spike, or running out the clock
before you plant. First to 4 round wins takes the match.

Between rounds you get a Buy Phase — spend credits (earned from kills, plants, and round
wins/losses) on better weapons and grenades.

### Controls

| Key           | Action                                   |
|---------------|-------------------------------------------|
| W A S D       | Move                                     |
| Mouse         | Aim                                      |
| Left Click    | Fire                                     |
| R             | Reload                                   |
| Hold E        | Plant the Spike (must be standing in the site zone) |
| Q             | Throw Smoke Grenade (blocks line of sight) |
| F             | Throw Flash Grenade (blinds bots in radius) |

### Simplifications from a real tactical shooter

This is a one-session demo build, not a competitive game — a few things are simplified
on purpose: you always play the Attacker side (no side swap), grenades throw through
walls rather than being blocked by them, there's a single map/site, and there's no
matchmaking or netcode — bots are simple local AI, not networked opponents.

## Running locally

No build step needed. Either:
- Open `index.html` directly in a browser, or
- Serve the folder (recommended, avoids browser file:// restrictions in some cases):
  ```
  python -m http.server 8000
  ```
  then visit `http://localhost:8000`.

## Deployment

This repo is a static site — it's deployed via **GitHub Pages**, which means once enabled,
GitHub's servers host it continuously. There is no process running on any personal machine
to keep alive.
