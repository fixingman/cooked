"use client";
import { useRolledValue } from "@/hooks/useRolledValue";

/** A number that counts from its old value to the new one. */
export function RollingNumber({ value }: { value: number }) {
  // the delay lets a side panel finish sliding away first
  const shown = useRolledValue(value, 0.9, 0.25);
  // keep the precision of the target (trans fat has one decimal)
  const decimals = Number.isInteger(value) ? 0 : 1;
  return <>{Number(shown.toFixed(decimals))}</>;
}
