/** Display formatting only; the original Laravel label and UUID are retained. */
export function displayLabel(label: string) { return label.replace(/_/g, ' ').replace(/\s+/g, ' ').trim(); }
export function optionLabel(label: string, group: string) {
  const text = displayLabel(label);
  const prefix = `${displayLabel(group)} `;
  return text.toLowerCase().startsWith(prefix.toLowerCase()) ? text.slice(prefix.length) : text;
}
