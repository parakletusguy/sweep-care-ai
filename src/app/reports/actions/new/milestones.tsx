"use client";

import { useState } from "react";

export function Milestones({ heading, title, due, add, remove }: { heading: string; title: string; due: string; add: string; remove: string }) {
  const [count, setCount] = useState(1);
  return (
    <fieldset className="space-y-3">
      <legend className="font-semibold">{heading}</legend>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="grid gap-3 sm:grid-cols-2">
          <label className="block">{title} {index + 1}
            <input className="field" name="milestoneTitle" required maxLength={300} />
          </label>
          <label className="block">{due} {index + 1}
            <input className="field" name="milestoneDueOn" type="date" required />
          </label>
        </div>
      ))}
      <div className="flex flex-wrap gap-x-4">
        {count < 50 && <button type="button" className="min-h-11 text-teal-800 underline" onClick={() => setCount(count + 1)}>{add}</button>}
        {count > 1 && <button type="button" className="min-h-11 text-teal-800 underline" onClick={() => setCount(count - 1)}>{remove}</button>}
      </div>
    </fieldset>
  );
}
