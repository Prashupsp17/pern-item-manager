-- LIC-style: schemes → many form_definitions → many form_submissions (enrollments)
-- Run after 002_form_definitions.sql on Neon.

CREATE TABLE IF NOT EXISTS schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_schemes_code_status ON schemes (code, status);

ALTER TABLE form_definitions
  ADD COLUMN IF NOT EXISTS scheme_id UUID REFERENCES schemes (id) ON DELETE SET NULL;

ALTER TABLE form_definitions
  ADD COLUMN IF NOT EXISTS form_code VARCHAR(50);

CREATE INDEX IF NOT EXISTS idx_form_definitions_scheme_id
  ON form_definitions (scheme_id);

CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100),
  email VARCHAR(150),
  phone VARCHAR(20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_email ON customers (email);

CREATE TABLE IF NOT EXISTS form_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scheme_id UUID NOT NULL REFERENCES schemes (id) ON DELETE RESTRICT,
  form_definition_id UUID NOT NULL REFERENCES form_definitions (id) ON DELETE RESTRICT,
  customer_id UUID REFERENCES customers (id) ON DELETE SET NULL,
  scheme_code VARCHAR(50) NOT NULL,
  form_slug VARCHAR(150) NOT NULL,
  form_code VARCHAR(50),
  form_version INT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_form_submissions_scheme_id ON form_submissions (scheme_id);
CREATE INDEX IF NOT EXISTS idx_form_submissions_form_id ON form_submissions (form_definition_id);
CREATE INDEX IF NOT EXISTS idx_form_submissions_customer_id ON form_submissions (customer_id);
CREATE INDEX IF NOT EXISTS idx_form_submissions_created_at ON form_submissions (created_at DESC);

-- Seed schemes (LIC-style products)
INSERT INTO schemes (code, name, description, status) VALUES
  (
    'TERM_LIFE',
    'Term Life Assurance',
    'Pure protection plan with fixed term and sum assured.',
    'active'
  ),
  (
    'ENDOWMENT',
    'Endowment Plan',
    'Savings plus life cover with maturity benefit.',
    'active'
  ),
  (
    'HEALTH_PLUS',
    'Health Plus Rider',
    'Hospitalization and critical illness rider forms.',
    'active'
  )
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  status = EXCLUDED.status,
  updated_at = NOW();

-- Link existing demo form to TERM_LIFE (training / sandbox)
UPDATE form_definitions fd
SET
  scheme_id = (SELECT id FROM schemes WHERE code = 'TERM_LIFE'),
  form_code = 'DEMO_REGISTRATION'
WHERE fd.slug = 'demo-registration';

-- Term Life: application + nominee
INSERT INTO form_definitions (
  slug, name, description, version, status, scheme_id, form_code, schema, submit_config
) VALUES
(
  'term-life-application',
  'Term Life — Application',
  'Main proposal form for term life scheme.',
  1,
  'published',
  (SELECT id FROM schemes WHERE code = 'TERM_LIFE'),
  'APPLICATION',
  $schema$
  {
    "meta": { "title": "Term Life Application", "submitButtonLabel": "Submit Application" },
    "fields": [
      { "name": "proposerName", "type": "text", "label": "Proposer full name", "required": true },
      { "name": "email", "type": "email", "label": "Email", "required": true },
      { "name": "sumAssured", "type": "text", "label": "Sum assured (INR)", "required": true },
      { "name": "termYears", "type": "select", "label": "Policy term", "required": true,
        "options": [
          { "value": "10", "label": "10 years" },
          { "value": "15", "label": "15 years" },
          { "value": "20", "label": "20 years" }
        ]
      }
    ]
  }
  $schema$::jsonb,
  $submit$
  { "method": "POST", "path": "/api/forms/term-life-application/submit", "successMessage": "Application received" }
  $submit$::jsonb
),
(
  'term-life-nominee',
  'Term Life — Nominee',
  'Nominee details for term life enrolment.',
  1,
  'published',
  (SELECT id FROM schemes WHERE code = 'TERM_LIFE'),
  'NOMINEE',
  $schema$
  {
    "meta": { "title": "Nominee Details", "submitButtonLabel": "Save Nominee" },
    "fields": [
      { "name": "nomineeName", "type": "text", "label": "Nominee name", "required": true },
      { "name": "relationship", "type": "select", "label": "Relationship", "required": true,
        "options": [
          { "value": "spouse", "label": "Spouse" },
          { "value": "child", "label": "Child" },
          { "value": "parent", "label": "Parent" }
        ]
      },
      { "name": "nomineeShare", "type": "text", "label": "Share %", "required": true }
    ]
  }
  $schema$::jsonb,
  $submit$
  { "method": "POST", "path": "/api/forms/term-life-nominee/submit", "successMessage": "Nominee saved" }
  $submit$::jsonb
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  scheme_id = EXCLUDED.scheme_id,
  form_code = EXCLUDED.form_code,
  schema = EXCLUDED.schema,
  submit_config = EXCLUDED.submit_config,
  updated_at = NOW();

-- Endowment forms
INSERT INTO form_definitions (
  slug, name, description, version, status, scheme_id, form_code, schema, submit_config
) VALUES
(
  'endowment-application',
  'Endowment — Application',
  'Proposal form for endowment plan.',
  1,
  'published',
  (SELECT id FROM schemes WHERE code = 'ENDOWMENT'),
  'APPLICATION',
  $schema$
  {
    "meta": { "title": "Endowment Application", "submitButtonLabel": "Submit" },
    "fields": [
      { "name": "proposerName", "type": "text", "label": "Proposer name", "required": true },
      { "name": "premiumPayingTerm", "type": "select", "label": "Premium paying term", "required": true,
        "options": [
          { "value": "10", "label": "10" },
          { "value": "15", "label": "15" },
          { "value": "20", "label": "20" }
        ]
      },
      { "name": "annualPremium", "type": "text", "label": "Annual premium (INR)", "required": true }
    ]
  }
  $schema$::jsonb,
  '{"method":"POST","path":"/api/forms/endowment-application/submit","successMessage":"Endowment application received"}'::jsonb
),
(
  'endowment-medical',
  'Endowment — Medical Declaration',
  'Health declaration for endowment enrolment.',
  1,
  'published',
  (SELECT id FROM schemes WHERE code = 'ENDOWMENT'),
  'MEDICAL',
  $schema$
  {
    "meta": { "title": "Medical Declaration", "submitButtonLabel": "Declare" },
    "fields": [
      { "name": "heightCm", "type": "text", "label": "Height (cm)", "required": true },
      { "name": "weightKg", "type": "text", "label": "Weight (kg)", "required": true },
      { "name": "smoker", "type": "radio", "label": "Tobacco use?", "required": true,
        "options": [
          { "value": "no", "label": "No" },
          { "value": "yes", "label": "Yes" }
        ]
      }
    ]
  }
  $schema$::jsonb,
  '{"method":"POST","path":"/api/forms/endowment-medical/submit","successMessage":"Medical declaration saved"}'::jsonb
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  scheme_id = EXCLUDED.scheme_id,
  form_code = EXCLUDED.form_code,
  schema = EXCLUDED.schema,
  submit_config = EXCLUDED.submit_config,
  updated_at = NOW();

-- Health Plus forms
INSERT INTO form_definitions (
  slug, name, description, version, status, scheme_id, form_code, schema, submit_config
) VALUES
(
  'health-plus-enrollment',
  'Health Plus — Enrollment',
  'Rider enrollment form.',
  1,
  'published',
  (SELECT id FROM schemes WHERE code = 'HEALTH_PLUS'),
  'ENROLLMENT',
  $schema$
  {
    "meta": { "title": "Health Plus Enrollment", "submitButtonLabel": "Enroll" },
    "fields": [
      { "name": "policyNumber", "type": "text", "label": "Base policy number", "required": true },
      { "name": "coverAmount", "type": "select", "label": "Rider cover", "required": true,
        "options": [
          { "value": "5L", "label": "5 Lakh" },
          { "value": "10L", "label": "10 Lakh" }
        ]
      }
    ]
  }
  $schema$::jsonb,
  '{"method":"POST","path":"/api/forms/health-plus-enrollment/submit","successMessage":"Rider enrollment submitted"}'::jsonb
),
(
  'health-plus-claim-intimation',
  'Health Plus — Claim Intimation',
  'Initial claim notification form.',
  1,
  'published',
  (SELECT id FROM schemes WHERE code = 'HEALTH_PLUS'),
  'CLAIM',
  $schema$
  {
    "meta": { "title": "Claim Intimation", "submitButtonLabel": "Intimate Claim" },
    "fields": [
      { "name": "hospitalName", "type": "text", "label": "Hospital", "required": true },
      { "name": "admissionDate", "type": "date", "label": "Admission date", "required": true },
      { "name": "diagnosis", "type": "textarea", "label": "Diagnosis summary", "required": true }
    ]
  }
  $schema$::jsonb,
  '{"method":"POST","path":"/api/forms/health-plus-claim-intimation/submit","successMessage":"Claim intimated"}'::jsonb
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  scheme_id = EXCLUDED.scheme_id,
  form_code = EXCLUDED.form_code,
  schema = EXCLUDED.schema,
  submit_config = EXCLUDED.submit_config,
  updated_at = NOW();