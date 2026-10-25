import type { FormField, FormSchema } from '@/types/formDefinition';
import styles from './DynamicForm.module.css';

function FieldLabel({ field }: { field: FormField }) {
  return (
    <label className={styles.label} htmlFor={field.type === 'radio' ? undefined : field.name}>
      {field.label}
      {field.required && <span className={styles.requiredMark} aria-hidden="true">*</span>}
    </label>
  );
}

function DynamicField({ field }: { field: FormField }) {
  const required = field.required ?? false;
  const placeholder = field.placeholder ?? '';

  switch (field.type) {
    case 'textarea':
      return (
        <div className={styles.field}>
          <FieldLabel field={field} />
          <textarea
            id={field.name}
            name={field.name}
            className={styles.textarea}
            placeholder={placeholder}
            required={required}
          />
        </div>
      );

    case 'select':
      return (
        <div className={styles.field}>
          <FieldLabel field={field} />
          <select
            id={field.name}
            name={field.name}
            className={styles.select}
            required={required}
            defaultValue=""
          >
            {placeholder && (
              <option value="" disabled>
                {placeholder}
              </option>
            )}
            {(field.options ?? []).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      );

    case 'radio':
      return (
        <div className={styles.field} role="group" aria-labelledby={`${field.name}-legend`}>
          <span id={`${field.name}-legend`} className={styles.label}>
            {field.label}
            {required && <span className={styles.requiredMark} aria-hidden="true">*</span>}
          </span>
          <div className={styles.radioGroup}>
            {(field.options ?? []).map((opt) => (
              <label key={opt.value} className={styles.radioOption}>
                <input
                  type="radio"
                  name={field.name}
                  value={opt.value}
                  required={required}
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>
      );

    case 'checkbox':
      return (
        <div className={styles.field}>
          <label className={styles.checkboxOption}>
            <input
              type="checkbox"
              id={field.name}
              name={field.name}
              value="true"
              required={required}
            />
            <span>
              {field.label}
              {required && <span className={styles.requiredMark} aria-hidden="true">*</span>}
            </span>
          </label>
        </div>
      );

    case 'email':
    case 'tel':
    case 'date':
    case 'text':
      return (
        <div className={styles.field}>
          <FieldLabel field={field} />
          <input
            id={field.name}
            name={field.name}
            type={field.type}
            className={styles.input}
            placeholder={placeholder}
            required={required}
          />
        </div>
      );

    default:
      return (
        <div className={styles.field}>
          <FieldLabel field={field} />
          <input
            id={field.name}
            name={field.name}
            type="text"
            className={styles.input}
            placeholder={placeholder}
            required={required}
          />
          <p className={styles.hint}>Unsupported type &quot;{field.type}&quot; — shown as text.</p>
        </div>
      );
  }
}

type DynamicFormProps = {
  schema: FormSchema;
};

export default function DynamicForm({ schema }: DynamicFormProps) {
  const { meta, fields } = schema;
  const submitLabel = meta.submitButtonLabel ?? 'Submit';

  return (
    <form className={styles.form} noValidate>
      {fields.map((field) => (
        <DynamicField key={field.name} field={field} />
      ))}
      <button type="button" className={styles.submit}>
        {submitLabel}
      </button>
    </form>
  );
}
