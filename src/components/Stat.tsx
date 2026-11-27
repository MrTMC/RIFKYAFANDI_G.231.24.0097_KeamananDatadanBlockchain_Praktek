export function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "danger" | "success";
}) {
  const c =
    tone === "danger"
      ? "text-destructive"
      : tone === "success"
        ? "text-success"
        : "text-foreground";
  return (
    <div className="border-t-2 border-ink pt-3">
      <div className="label-mono text-muted-foreground">{label}</div>
      <div className={`tnum mt-2 font-display text-4xl font-bold leading-none ${c}`}>{value}</div>
    </div>
  );
}
