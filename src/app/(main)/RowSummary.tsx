type SummaryProps = {
  name: React.ReactNode;
  meta: string;
  label: string;
  value: string;
  expanded: boolean;
  onToggle: () => void;
  columns: number;
};

export default function RowSummary({ name, meta, label, value, expanded, onToggle, columns }: SummaryProps) {
  return (
    <td colSpan={columns} className="vc-summary">
      <button type="button" aria-expanded={expanded} onClick={onToggle}>
        <span><strong>{name}</strong><small>{meta}</small></span>
        <span className="text-right"><small>{label}</small><strong className="vc-num">{value}</strong></span>
        <span className="vc-disclosure">{expanded ? "접기" : "상세"}</span>
      </button>
    </td>
  );
}
