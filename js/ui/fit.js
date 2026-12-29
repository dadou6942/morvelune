// Keeps a whole screen in view: the page is tightened step by step until nothing
// has to be scrolled. The steps themselves are written in css/style.css, on [data-fit].

const LOOSEST = 0;
const TIGHTEST = 4;

export function createFitter(root, boxes) {
  const overflows = () => boxes.some((box) => box.scrollHeight > box.clientHeight + 1);
  let width = 0;
  let height = 0;

  function fit() {
    for (let level = LOOSEST; level <= TIGHTEST; level += 1) {
      root.dataset.fit = level;
      if (!overflows()) return;
    }
  }

  new ResizeObserver(([{ contentRect }]) => {
    if (contentRect.width === width && contentRect.height === height) return;
    ({ width, height } = contentRect);
    fit();
  }).observe(root);
  document.fonts?.ready.then(fit);
  return fit;
}
