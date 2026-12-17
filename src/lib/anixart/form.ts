export function encodeForm(fields: Record<string, string>): string {
  return Object.entries(fields)
    .map(([key, value]) => `${encodeFormKey(key)}=${encodeFormValue(value)}`)
    .join("&");
}

function encodeFormKey(value: string): string {
  return encodeURIComponent(value);
}

function encodeFormValue(value: string): string {
  return encodeURIComponent(value).replace(/%21/g, "!");
}
