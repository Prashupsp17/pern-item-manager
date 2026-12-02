import { Router } from 'express';
import { pool } from '../db/pool.js';
import { writeLimiter } from '../middleware/rateLimit.js';
import { validateFormPayload } from '../utils/validateFormPayload.js';

interface FormDefinitionRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  version: number;
  status: string;
  scheme_id: string | null;
  form_code: string | null;
  schema: { meta?: unknown; fields: { name: string; type: string; label: string; required?: boolean }[] };
  submit_config: unknown | null;
  created_at: Date;
  updated_at: Date;
  scheme_code?: string | null;
  scheme_name?: string | null;
}

function mapFormDefinitionRow(row: FormDefinitionRow) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    version: row.version,
    status: row.status,
    formCode: row.form_code,
    scheme: row.scheme_id
      ? {
          id: row.scheme_id,
          code: row.scheme_code ?? undefined,
          name: row.scheme_name ?? undefined,
        }
      : null,
    schema: row.schema,
    submit_config: row.submit_config,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

const router = Router();

router.get('/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug ?? '').trim();

    if (!slug) {
      res.status(400).json({ error: 'Slug is required' });
      return;
    }

    const result = await pool.query<FormDefinitionRow>(
      `SELECT f.id, f.slug, f.name, f.description, f.version, f.status,
              f.scheme_id, f.form_code, f.schema, f.submit_config,
              f.created_at, f.updated_at,
              s.code AS scheme_code, s.name AS scheme_name
       FROM form_definitions f
       LEFT JOIN schemes s ON s.id = f.scheme_id
       WHERE f.slug = $1 AND f.status = 'published'`,
      [slug],
    );
    const row = result.rows[0];

    if (!row) {
      res.status(404).json({ error: 'Form not found' });
      return;
    }
    res.json(mapFormDefinitionRow(row));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/:slug/submit', writeLimiter, async (req, res) => {
  try {
    const slug = String(req.params.slug ?? '').trim();
    if (!slug) {
      res.status(400).json({ error: 'Slug is required' });
      return;
    }

    const formResult = await pool.query<FormDefinitionRow>(
      `SELECT f.id, f.slug, f.name, f.description, f.version, f.status,
              f.scheme_id, f.form_code, f.schema, f.submit_config,
              f.created_at, f.updated_at,
              s.code AS scheme_code, s.name AS scheme_name
       FROM form_definitions f
       INNER JOIN schemes s ON s.id = f.scheme_id
       WHERE f.slug = $1 AND f.status = 'published'`,
      [slug],
    );
    const form = formResult.rows[0];

    if (!form) {
      res.status(404).json({ error: 'Form not found' });
      return;
    }

    if (!form.scheme_id || !form.scheme_code) {
      res.status(400).json({ error: 'Form is not linked to a scheme' });
      return;
    }

    const payload =
      typeof req.body?.payload === 'object' && req.body.payload !== null
        ? (req.body.payload as Record<string, unknown>)
        : (req.body as Record<string, unknown>);

    const validationErrors = validateFormPayload(form.schema, payload);
    if (validationErrors.length > 0) {
      res.status(400).json({ error: 'Validation failed', details: validationErrors });
      return;
    }

    const customerInput = req.body?.customer as
      | { firstName?: string; lastName?: string; email?: string; phone?: string }
      | undefined;

    let customerId: string | null = null;
    const firstName =
      customerInput?.firstName ??
      (typeof payload.proposerName === 'string' ? payload.proposerName : undefined) ??
      (typeof payload.fullName === 'string' ? payload.fullName : undefined);
    const email =
      customerInput?.email ?? (typeof payload.email === 'string' ? payload.email : undefined);

    if (firstName || email) {
      const customerResult = await pool.query<{ id: string }>(
        `INSERT INTO customers (first_name, last_name, email, phone)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [
          firstName ?? 'Unknown',
          customerInput?.lastName ?? null,
          email ?? null,
          customerInput?.phone ?? (typeof payload.mobile === 'string' ? payload.mobile : null),
        ],
      );
      customerId = customerResult.rows[0]?.id ?? null;
    }

    const submissionResult = await pool.query<{ id: string; created_at: Date }>(
      `INSERT INTO form_submissions (
         scheme_id, form_definition_id, customer_id,
         scheme_code, form_slug, form_code, form_version, payload
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       RETURNING id, created_at`,
      [
        form.scheme_id,
        form.id,
        customerId,
        form.scheme_code,
        form.slug,
        form.form_code,
        form.version,
        JSON.stringify(payload),
      ],
    );

    const submission = submissionResult.rows[0];
    const successMessage =
      typeof form.submit_config === 'object' &&
      form.submit_config !== null &&
      'successMessage' in form.submit_config
        ? String((form.submit_config as { successMessage: string }).successMessage)
        : 'Form submitted successfully';

    res.status(201).json({
      message: successMessage,
      submissionId: submission.id,
      schemeCode: form.scheme_code,
      formSlug: form.slug,
      createdAt: submission.created_at.toISOString(),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to submit form' });
  }
});

router.get('/:slug/submissions', async (req, res) => {
  try {
    const slug = String(req.params.slug ?? '').trim();
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));

    const result = await pool.query(
      `SELECT sub.id, sub.payload, sub.created_at, sub.form_version,
              c.first_name, c.last_name, c.email,
              s.code AS scheme_code, f.name AS form_name
       FROM form_submissions sub
       INNER JOIN form_definitions f ON f.id = sub.form_definition_id
       INNER JOIN schemes s ON s.id = sub.scheme_id
       LEFT JOIN customers c ON c.id = sub.customer_id
       WHERE f.slug = $1
       ORDER BY sub.created_at DESC
       LIMIT $2`,
      [slug, limit],
    );

    res.json({ formSlug: slug, data: result.rows, total: result.rows.length });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch submissions' });
  }
});

export default router;