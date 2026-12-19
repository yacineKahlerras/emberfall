// Title screen decoration: embers drifting up behind the card. Runs once, when this module is imported.

// ---------- title screen: embers drifting up behind the card ----------
{
  const layer = document.getElementById('title-embers');
  if (layer) {
    let seed = 3;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 34; i++) {
      const ember = document.createElement('i');
      const size = 2 + random() * 3.5;
      ember.style.cssText =
        `left:${(random() * 100).toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;` +
        `--dx:${((random() - 0.5) * 160).toFixed(0)}px;--o:${(0.35 + random() * 0.6).toFixed(2)};` +
        `animation-duration:${(7 + random() * 9).toFixed(1)}s,${(1.4 + random() * 2).toFixed(1)}s;animation-delay:${(-random() * 16).toFixed(1)}s,${(-random() * 3).toFixed(1)}s`;
      layer.appendChild(ember);
    }
  }
}

export {};
