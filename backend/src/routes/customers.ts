import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();

router.get('/:id/submissions', async (req, res) => {
  try {
    const id = String(req.params.id ?? '').trim();
    const result = await pool.query(
      `SELECT
         sub.id,
         sub.form_slug,
         sub.form_code,
         sub.payload,
         sub.created_at,
         s.code AS scheme_code,
         s.name AS scheme_name,
         f.name AS form_name
       FROM form_submissions sub
       INNER JOIN customers c ON c.id = sub.customer_id
       INNER JOIN form_definitions f ON f.id = sub.form_definition_id
       INNER JOIN schemes s ON s.id = sub.scheme_id
       WHERE c.id = $1
       ORDER BY sub.created_at DESC`,
      [id],
    );

    if (result.rows.length === 0) {
      const exists = await pool.query(`SELECT 1 FROM customers WHERE id = $1`, [id]);
      if (exists.rowCount === 0) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }
    }

    res.json({ customerId: id, data: result.rows, total: result.rows.length });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch customer submissions' });
  }
});

export default router;