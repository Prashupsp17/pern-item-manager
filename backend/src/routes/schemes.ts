import { Router } from 'express';
import { pool } from '../db/pool.js';

interface SchemeRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
}

interface SchemeFormRow {
  id: string;
  slug: string;
  name: string;
  form_code: string | null;
  status: string;
  version: number;
}

function mapScheme(row: SchemeRow) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const result = await pool.query<SchemeRow>(
      `SELECT id, code, name, description, status, created_at, updated_at
       FROM schemes
       WHERE status = 'active'
       ORDER BY name`,
    );
    res.json({ data: result.rows.map(mapScheme), total: result.rows.length });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch schemes' });
  }
});

router.get('/:code', async (req, res) => {
  try {
    const code = String(req.params.code ?? '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Scheme code is required' });
      return;
    }

    const schemeResult = await pool.query<SchemeRow>(
      `SELECT id, code, name, description, status, created_at, updated_at
       FROM schemes
       WHERE code = $1 AND status = 'active'`,
      [code],
    );
    const scheme = schemeResult.rows[0];
    if (!scheme) {
      res.status(404).json({ error: 'Scheme not found' });
      return;
    }

    const formsResult = await pool.query<SchemeFormRow>(
      `SELECT id, slug, name, form_code, status, version
       FROM form_definitions
       WHERE scheme_id = $1 AND status = 'published'
       ORDER BY form_code NULLS LAST, name`,
      [scheme.id],
    );

    res.json({
      scheme: mapScheme(scheme),
      forms: formsResult.rows.map((f) => ({
        id: f.id,
        slug: f.slug,
        name: f.name,
        formCode: f.form_code,
        version: f.version,
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch scheme' });
  }
});

router.get('/:code/forms', async (req, res) => {
  try {
    const code = String(req.params.code ?? '').trim().toUpperCase();
    const result = await pool.query<SchemeFormRow & { scheme_code: string }>(
      `SELECT f.id, f.slug, f.name, f.form_code, f.status, f.version, s.code AS scheme_code
       FROM form_definitions f
       INNER JOIN schemes s ON s.id = f.scheme_id
       WHERE s.code = $1 AND s.status = 'active' AND f.status = 'published'
       ORDER BY f.form_code NULLS LAST, f.name`,
      [code],
    );

    if (result.rows.length === 0) {
      const schemeCheck = await pool.query(`SELECT 1 FROM schemes WHERE code = $1`, [code]);
      if (schemeCheck.rowCount === 0) {
        res.status(404).json({ error: 'Scheme not found' });
        return;
      }
    }

    res.json({
      schemeCode: code,
      data: result.rows.map((f) => ({
        id: f.id,
        slug: f.slug,
        name: f.name,
        formCode: f.form_code,
        version: f.version,
      })),
      total: result.rows.length,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch scheme forms' });
  }
});

router.get('/:code/submissions', async (req, res) => {
  try {
    const code = String(req.params.code ?? '').trim().toUpperCase();
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));

    const result = await pool.query(
      `SELECT
         sub.id,
         sub.form_slug,
         sub.form_code,
         sub.form_version,
         sub.payload,
         sub.created_at,
         f.name AS form_name,
         c.first_name,
         c.last_name,
         c.email
       FROM form_submissions sub
       INNER JOIN schemes s ON s.id = sub.scheme_id
       INNER JOIN form_definitions f ON f.id = sub.form_definition_id
       LEFT JOIN customers c ON c.id = sub.customer_id
       WHERE s.code = $1
       ORDER BY sub.created_at DESC
       LIMIT $2`,
      [code, limit],
    );

    res.json({ schemeCode: code, data: result.rows, total: result.rows.length });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch submissions' });
  }
});

export default router;