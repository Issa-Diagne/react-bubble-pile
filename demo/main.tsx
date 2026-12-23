import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { BubblePile } from "../src";
import "../src/style.css";
import "./demo.css";

type Fruit = { id: number; name: string; size: number; tone: number };
const NAMES = ["Mango", "Lime", "Papaya", "Fig", "Guava", "Kiwi", "Lychee", "Peach", "Baobab", "Plum", "Orange", "Date", "Melon", "Cherry", "Tamarind", "Pear", "Coconut", "Grape", "Banana", "Apple", "Hibiscus", "Quince", "Apricot", "Pomelo"];
const fruit = (id: number): Fruit => {
  const name = NAMES[id % NAMES.length]!;
  return { id, name, size: 34 + name.length * 2.4 + ((id * 7) % 4) * 5, tone: id % 4 };
};
// Smaller on a phone, so the whole pile fits in the box.
const scale = window.innerWidth < 640 ? 0.66 : 1;
const FIRST = Array.from({ length: 22 }, (_, i) => fruit(i));

function Demo() {
  const [items, setItems] = useState(FIRST);
  const [next, setNext] = useState(FIRST.length);
  const [moon, setMoon] = useState(false);
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);

  return (
    <main>
      <header>
        <h1>react-bubble-pile</h1>
        <p>Catch a bubble and throw it. Click one to pick it.</p>
        <div className="actions">
          <button onClick={() => { setItems((all) => [...all, fruit(next)]); setNext(next + 1); }}>Add one</button>
          <button onClick={() => setItems((all) => all.slice(0, -1))} disabled={!items.length}>Remove one</button>
          <button aria-pressed={moon} onClick={() => setMoon(!moon)}>Moon gravity</button>
          <button onClick={() => setRound(round + 1)}>Drop again</button>
        </div>
        <p role="status">{picked ? `You picked ${picked}` : "\u00a0"}</p>
      </header>
      <BubblePile key={round} className="pile" aria-label="Fruit" items={items} gravity={moon ? 0.15 : 1}
        radius={(f) => f.size * scale} bubbleClassName={(f) => `bubble tone-${f.tone}`} onSelect={(f) => setPicked(f.name)}>
        {(f) => f.name}
      </BubblePile>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Demo /></StrictMode>);
