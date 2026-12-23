# react-bubble-pile

Bubbles that fall, pile up, and can be caught and thrown. A React component with no physics library.

**[Try the demo](https://issa-diagne.github.io/react-bubble-pile/)**

Good for a tech stack, a list of tags, a set of topics to pick from.

```sh
npm install react-bubble-pile
```

> Not on npm yet: the first release is on its way.

## Usage

```tsx
import { BubblePile } from "react-bubble-pile";
import "react-bubble-pile/style.css"; // optional: a plain starting look

<BubblePile items={["React", "TypeScript", "Vite", "Node"]} aria-label="My tools" />
```

With your own data and content:

```tsx
<BubblePile
  items={tools}
  radius={(tool) => 30 + tool.level * 6}
  bubbleClassName={(tool) => `bubble ${tool.family}`}
  onSelect={(tool) => open(tool)}
  className="pile"
>
  {(tool) => (
    <>
      <img src={tool.logo} alt="" width={20} />
      <span>{tool.name}</span>
    </>
  )}
</BubblePile>
```

**Give the pile a height** (`style.css` sets 400px). Its width follows its parent.
Each bubble is a `<button>`, so put text and images in it, not links or other buttons.

## Props

| Prop | Default | |
| --- | --- | --- |
| `items` | required | The list. Strings work as they are. |
| `children` | the string | `(item, index) => ReactNode`, what a bubble shows. |
| `itemKey` | the string, `item.id`, or the index | A stable, unique key. |
| `radius` | `44`, or fitted to the text for strings | Pixels, or `(item, index) => number`. |
| `onSelect` | | Called on click, tap or Enter, never after a drag. |
| `gravity` | `1` | `0.2` feels like the moon. |
| `bounce` | `0.3` | From 0 to 1. |
| `replay` | `false` | Falls again each time the pile comes back on screen. |
| `bubbleClassName` | | A class, or `(item, index) => string`. |
| `className`, `style`, `aria-label` | | For the list itself. |

Add or remove items and only the new ones fall. To drop everything again, change the component's `key`.

For your own CSS, a bubble has `data-bubble`, and `data-held` while it is held.

## What it takes care of

- **Idle means idle.** The animation stops once the pile is at rest, or off screen.
- **Same speed on every screen**, 60 Hz or 120 Hz.
- **Keyboard.** The pile is one tab stop: left and right arrows move between bubbles, up tosses one.
- **Reduced motion.** The pile is shown already settled, and nothing moves.
- **Server rendering.** The content is in the HTML; the fall starts in the browser.

## Limits

- Every bubble is compared with every other one: comfortable up to about 100.
- Bubbles must fit in the box. If they do not, the pile rises above the top edge and is cut off.
- On a touch screen, a finger that starts on a bubble moves the bubble, not the page. Leave some room around a tall pile.

## Development

```sh
npm install
npm run dev        # the demo
npm test
npm run build
```

## License

MIT © [Issa Diagne](https://issadiagne.dev)
