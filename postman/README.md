# Postman — PERN Item Manager

## Import

1. Postman → **Import** → choose both files:
   - `Pern-Backend.postman_collection.json`
   - `Pern-Local.postman_environment.json`
2. Select environment **Pern Local** (top right).
3. Start backend: `npm run dev` in `backend/`.

## LIC demo order

1. Health Check  
2. List Schemes  
3. Scheme Detail + Forms (`TERM_LIFE`)  
4. Get Form By Slug (`term-life-application`)  
5. Submit Form  
6. Scheme Submissions  

Run SQL `backend/sql/004_lic_schemes.sql` on Neon before LIC endpoints.

## Production

Duplicate environment **Pern Local** → set `baseUrl` to your deployed API (no trailing slash).