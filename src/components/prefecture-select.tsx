import { PREFECTURES, type Prefecture } from "@/lib/constants";

export function PrefectureSelect({ value, emptyLabel, onChange }: { value: Prefecture | null; emptyLabel: string; onChange: (value: Prefecture | null) => void }) {
  return (
    <select className="field" value={value ?? ""} onChange={(e) => onChange((e.target.value || null) as Prefecture | null)}>
      <option value="">{emptyLabel}</option>
      {PREFECTURES.map((name) => <option key={name}>{name}</option>)}
    </select>
  );
}
