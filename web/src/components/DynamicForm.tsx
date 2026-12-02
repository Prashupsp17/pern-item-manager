'use client';

import { FormEvent, useState } from 'react';
import { getApiBaseUrl } from '@/lib/api';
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
                <input type="radio" name={field.name} value={opt.value} required={required} />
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
            <input type="checkbox" id={field.name} name={field.name} value="true" required={required} />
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

function buildPayload(form: HTMLFormElement, fields: FormField[]): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.type === 'checkbox') {
      const el = form.elements.namedItem(field.name) as HTMLInputElement | null;
      payload[field.name] = Boolean(el && 'checked' in el && el.checked);
    } else {
      const value = new FormData(form).get(field.name);
      payload[field.name] = value === null ? '' : String(value);
    }
  }
  return payload;
}

function buildCustomer(payload: Record<string, unknown>) {
  const firstName =
    (typeof payload.proposerName === 'string' && payload.proposerName) ||
    (typeof payload.fullName === 'string' && payload.fullName) ||
    undefined;
  const email = typeof payload.email === 'string' ? payload.email : undefined;
  const phone =
    (typeof payload.mobile === 'string' && payload.mobile) ||
    (typeof payload.phone === 'string' && payload.phone) ||
    undefined;
  if (!firstName && !email && !phone) return undefined;
  const nameParts = firstName?.trim().split(/\s+/) ?? [];
  return {
    firstName: nameParts[0] ?? firstName ?? 'Unknown',
    lastName: nameParts.length > 1 ? nameParts.slice(1).join(' ') : undefined,
    email,
    phone,
  };
}

type DynamicFormProps = {
  formSlug: string;
  schema: FormSchema;
};

export default function DynamicForm({ formSlug, schema }: DynamicFormProps) {
  const { meta, fields } = schema;
  const submitLabel = meta.submitButtonLabel ?? 'Submit';
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus('loading');
    setMessage(null);

    const form = e.currentTarget;
    const payload = buildPayload(form, fields);
    const customer = buildCustomer(payload);

    try {
      const res = await fetch(`${getApiBaseUrl()}/forms/${encodeURIComponent(formSlug)}/submit`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload, customer }),
      });

      const body = (await res.json()) as {
        message?: string;
        error?: string;
        details?: string[];
        submissionId?: string;
      };

      if (!res.ok) {
        const detailText = body.details?.length ? `: ${body.details.join('; ')}` : '';
        throw new Error((body.error ?? 'Submit failed') + detailText);
      }

      setStatus('success');
      setMessage(body.message ?? 'Submitted successfully');
      form.reset();
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Submit failed');
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {fields.map((field) => (
        <DynamicField key={field.name} field={field} />
      ))}
      <button type="submit" className={styles.submit} disabled={status === 'loading'}>
        {status === 'loading' ? 'Submitting…' : submitLabel}
      </button>
      {message && (
        <p
          className={status === 'success' ? styles.success : styles.error}
          role={status === 'error' ? 'alert' : 'status'}
        >
          {message}
        </p>
      )}
    </form>
  );
}