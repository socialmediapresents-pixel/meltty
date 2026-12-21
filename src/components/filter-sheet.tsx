"use client";

import { useState } from "react";
import { MAX_FILTER_AGE, MIN_AGE, REGIONS } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import type { DiscoverFilters } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";
import { Sheet } from "./sheet";
import { Button, ErrorText, Field } from "./ui";

const AGES = Array.from({ length: MAX_FILTER_AGE - MIN_AGE + 1 }, (_, i) => MIN_AGE + i);

export function FilterSheet({ filters, onClose }: { filters: DiscoverFilters; onClose: () => void }) {
  const [form, setForm] = useState(filters);
  const [error, setError] = useState("");
  return (
    <Sheet title="さがす条件" onClose={onClose}>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); getRepository().saveFilters(form).then(onClose, (err) => setError(errorMessage(err))); }}>
        <Field label="地域">
          <select className="field" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })}>
            <option value="">全国</option>
            {Object.entries(REGIONS).map(([region, list]) => (
              <optgroup key={region} label={region}>
                <option value={`region:${region}`}>{region}すべて</option>
                {list.map((p) => <option key={p} value={p}>{p}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="年齢（下限）"><select className="field" value={form.minAge} onChange={(e) => setForm({ ...form, minAge: Number(e.target.value), maxAge: Math.max(form.maxAge, Number(e.target.value)) })}>{AGES.map((a) => <option key={a} value={a}>{a}歳</option>)}</select></Field>
          <Field label="年齢（上限）"><select className="field" value={form.maxAge} onChange={(e) => setForm({ ...form, maxAge: Number(e.target.value), minAge: Math.min(form.minAge, Number(e.target.value)) })}>{AGES.map((a) => <option key={a} value={a}>{a === MAX_FILTER_AGE ? `${a}歳以上` : `${a}歳`}</option>)}</select></Field>
        </div>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full">この条件でさがす</Button>
      </form>
    </Sheet>
  );
}
