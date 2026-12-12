import { createHash } from 'node:crypto';

export function flattenWebhookPayload(
  value: unknown,
  prefix: string,
  output: Record<string, string>,
): void {
  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      flattenWebhookPayload(
        item,
        prefix ? `${prefix}.${index}` : `${index}`,
        output,
      );
    });

    return;
  }

  if (typeof value === 'object') {
    for (const [key, nestedValue] of Object.entries(
      value as Record<string, unknown>,
    )) {
      const path = prefix
        ? `${prefix}.${key}`
        : key;

      flattenWebhookPayload(
        nestedValue,
        path,
        output,
      );
    }

    return;
  }

  output[prefix] = String(value);
}

export function generateWebhookSignature(
  payload: Record<string, unknown>,
  secret: string,
): string {
  const flattened: Record<string, string> = {};

  flattenWebhookPayload(
    payload,
    '',
    flattened,
  );

  delete flattened['sign'];

  const joined = Object.entries(flattened)
    .filter(([, value]) => value !== '')
    .sort(([keyA], [keyB]) =>
      keyA < keyB ? -1 : keyA > keyB ? 1 : 0,
    )
    .map(([key, value]) => `${key}${value}`)
    .join('');

  return createHash('md5')
    .update(`${secret}${joined}${secret}`)
    .digest('hex');
}