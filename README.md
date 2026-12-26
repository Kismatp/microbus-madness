# Microbus Madness

Race a rival microbus driver from Kalanki to Ratnapark in about two minutes, and grab the passengers before he does. Seats for twelve, and six more can hang off the door if you drive gently. Game 6 of my [10 games in 10 days](https://games.kismatpoudel.com.np/) challenge, by [Kismat Poudel](https://kismatpoudel.com.np/).

```bash
npm install
npm run dev      # http://localhost:5176
npm test         # rules tests
npm run balance  # how much different kinds of driver earn
node tests/glitches.js  # counts vehicles overlapping, twitching or popping in
npm run build    # static site in dist/
```

## How to play

| | Steer | Brake | Horn |
|---|---|---|---|
| **Keyboard** | Left and right arrows, or A and D | Hold down arrow or S | Space |
| **Phone or tablet** | Drag on the road | Hold the Brake button | Horn button |

The bus drives itself forward. Stop inside a yellow box, on the left, and hold the brake while people get on. Each fare is रू25. Weaving, potholes and crashes shake people off the door. Traffic moves over when you honk. Cows do not, until the third time.

- **Rival:** whoever reaches a stop first gets the passengers. Arrive first for a रू200 bonus and the next driver challenges you, a little faster. There are five. Swerve into his bus and someone may fall off his door.
- **Close calls:** slip past three vehicles in a row without a crash for a speed boost.
- **Police:** with people on the door, brake at the checkpoint so they can duck, or pay a fine.

Esc or P pauses, R restarts, M turns the sound off.

## Sound

The effects are real recordings. The voices are written jokes, acted by a computer voice. Choose **Use your own voice** in the menu to shout the lines yourself. Credits: [voices](src/voices/README.md), [effects](src/sounds/README.md).

## How it's built

- `src/sim.js`: the rules, with no drawing or sound. Every number is in `RULES`.
- `src/route.js`: the shape of the road and the stops.
- `src/world.js`, `src/models.js`, `src/paint.js`: the street, vehicles and people, all made in code.
- `src/view.js`: the camera and movement. `src/main.js`: input, screens and the game loop. `src/audio.js`: sound. `src/recorder.js`, `src/own.js`: recording your own voice.
- `tests/bots.js`: pretend drivers used to check that the game is fair.

## Deployment

Every push to `main` runs the tests, builds the game and publishes it to GitHub Pages. The repository needs **Settings → Pages → Source** set to **GitHub Actions** once.
