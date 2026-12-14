function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export async function hashPasswordWithSalt(
  password: string,
  saltHex: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(new Uint8Array(digest));
}

export async function verifyPasswordWithSalt(
  password: string,
  saltHex: string,
  expectedHashHex: string,
): Promise<boolean> {
  const computed = await hashPasswordWithSalt(password, saltHex);
  return computed === expectedHashHex;
}
