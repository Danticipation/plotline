export function duplicateLotName(name: string): string {
  const base = name.trim() || "Back lot";
  const suffix = " (copy)";
  if (base.length + suffix.length > 80) {
    return `${base.slice(0, 80 - suffix.length)}${suffix}`;
  }
  return `${base}${suffix}`;
}
