/**
 * Provides a draggable region for frameless / hiddenInset windows.
 * On macOS, leaves space for the traffic light buttons.
 */
export default function WindowDragArea() {
  return (
    <div
      className="fixed top-0 left-0 right-0 h-8 z-[9999] bg-transparent pl-20"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    />
  );
}
