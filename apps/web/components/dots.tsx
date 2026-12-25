type Dot = { id: string; value: number /** Shown, but not counted. */; isOpen: boolean };

/** One dot for each cupper on a line from low to high. The numbers stand beside it as text. */
export function Dots({ low, high, dots }: { low: number; high: number; dots: Dot[] }) {
  return (
    <div className="spread-line" aria-hidden="true">
      {dots.map(({ id, value, isOpen }, index) => {
        // Equal scores stand side by side, or one cupper would hide another.
        const same = dots.filter((dot) => dot.value === value).length;
        const before = dots.slice(0, index).filter((dot) => dot.value === value).length;
        const shift = (before - (same - 1) / 2) * 10;
        const place = ((value - low) / (high - low)) * 100;
        return <i key={id} data-open={isOpen} style={{ left: `calc(${place}% + ${shift}px)` }} />;
      })}
    </div>
  );
}
