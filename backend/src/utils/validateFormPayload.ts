type FormField = {
  name: string;
  type: string;
  label: string;
  required?: boolean;
};

type FormSchema = {
  fields: FormField[];
};

export function validateFormPayload(
  schema: FormSchema,
  payload: Record<string, unknown>,
): string[] {
  const errors: string[] = [];

  for (const field of schema.fields) {
    const raw = payload[field.name];
    const empty =
      raw === undefined ||
      raw === null ||
      (typeof raw === 'string' && raw.trim() === '') ||
      (field.type === 'checkbox' && raw !== true && raw !== 'true' && raw !== 'on');

    if (field.required && empty) {
      errors.push(`${field.label} is required`);
    }
  }

  return errors;
}