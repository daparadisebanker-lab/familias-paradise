"use client";

import { useState, type ComponentProps } from "react";

/**
 * Text fields that keep what was typed when a save fails. A form with an action is cleared
 * by React as soon as the action ends, error or not; these hold their own value. To empty
 * one after a save, change its `key`.
 */
export function KeptTextarea({ initial = "", ...props }: { initial?: string } & Kept<"textarea">) {
  const [value, setValue] = useState(initial);
  return <textarea {...props} value={value} onChange={(e) => setValue(e.target.value)} />;
}

export function KeptInput({ initial = "", ...props }: { initial?: string } & Kept<"input">) {
  const [value, setValue] = useState(initial);
  return <input {...props} value={value} onChange={(e) => setValue(e.target.value)} />;
}

type Kept<T extends "input" | "textarea"> = Omit<
  ComponentProps<T>,
  "value" | "defaultValue" | "onChange"
>;
