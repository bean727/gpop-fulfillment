export default function QuantityPresets({
  value,
  limit,
  onChange,
  label = "Quick quantities",
}: {
  value: number;
  limit: number;
  onChange: (n: number) => void;
  label?: string;
}) {
  return (
    <div className="quantity-presets" role="group" aria-label={label}>
      <span>Quick quantity</span>
      {[1, 2, 3, 5].map((n) => (
        <button
          type="button"
          className="secondary small"
          key={n}
          disabled={n > limit}
          aria-pressed={value === n}
          onClick={() => onChange(n)}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
