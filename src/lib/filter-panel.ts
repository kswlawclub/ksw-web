// React 19 callback ref for floating <details> filters only. The browser owns
// summary activation and expanded state; the register owns the selected values.
export function filterPanelRef(panel: HTMLDetailsElement | null) {
  if (!panel) return;
  const doc = panel.ownerDocument;

  // Wait for a completed click/tap, not the pointerdown that starts a scroll.
  const outside = (event: MouseEvent) => {
    if (panel.open && event.button === 0 && !event.composedPath().includes(panel)) {
      panel.open = false;
    }
  };
  const escape = (event: KeyboardEvent) => {
    if (!panel.open || event.key !== "Escape" || event.defaultPrevented) return;
    if (event.target !== doc.body && !event.composedPath().includes(panel)) return;
    panel.open = false;
    panel.querySelector("summary")?.focus({ preventScroll: true });
  };

  doc.addEventListener("click", outside, true);
  doc.addEventListener("keydown", escape);
  return () => {
    doc.removeEventListener("click", outside, true);
    doc.removeEventListener("keydown", escape);
  };
}
