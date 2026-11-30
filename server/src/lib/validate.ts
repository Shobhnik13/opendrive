import { z } from 'zod';

import { HttpError } from './http-error.js';

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input, { reportInput: true });

  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.join('.');
    const missing = issue.code === 'invalid_type' && issue.input === undefined;
    const message = !field
      ? issue.message
      : missing
        ? `${field} is required`
        : `${field}: ${issue.message}`;

    throw new HttpError(400, 'invalid_input', message);
  }

  return result.data;
}

export const idParams = z.object({ id: z.coerce.number().int().positive() });
