CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS form_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  version INT NOT NULL DEFAULT 1,
  status VARCHAR(20) NOT NULL
    CHECK (status IN ('draft', 'published', 'archived')),
  schema JSONB NOT NULL,
  submit_config JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_form_definitions_slug_status
  ON form_definitions (slug, status);

INSERT INTO form_definitions (
  slug,
  name,
  description,
  version,
  status,
  schema,
  submit_config
) VALUES (
  'demo-registration',
  'Demo Registration',
  'Practice form: text, email, dropdown, mobile, date, textarea, radio, checkboxes',
  1,
  'published',
  $schema$
  {
    "meta": {
      "title": "Demo Registration",
      "submitButtonLabel": "Submit"
    },
    "fields": [
      {
        "name": "fullName",
        "type": "text",
        "label": "Full name",
        "placeholder": "Enter your full name",
        "required": true,
        "validation": { "minLength": 2, "maxLength": 100 }
      },
      {
        "name": "email",
        "type": "email",
        "label": "Email address",
        "placeholder": "you@example.com",
        "required": true,
        "validation": {
          "pattern": "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$",
          "patternMessage": "Enter a valid email address"
        }
      },
      {
        "name": "country",
        "type": "select",
        "label": "Country",
        "required": true,
        "placeholder": "Select country",
        "options": [
          { "value": "in", "label": "India" },
          { "value": "us", "label": "United States" },
          { "value": "uk", "label": "United Kingdom" }
        ]
      },
      {
        "name": "mobile",
        "type": "tel",
        "label": "Mobile number",
        "placeholder": "10-digit mobile number",
        "required": true,
        "validation": {
          "pattern": "^[6-9][0-9]{9}$",
          "patternMessage": "Enter a valid 10-digit Indian mobile number"
        }
      },
      {
        "name": "birthDate",
        "type": "date",
        "label": "Birth date",
        "required": true
      },
      {
        "name": "aboutYou",
        "type": "textarea",
        "label": "About you",
        "placeholder": "Write a short bio",
        "required": false,
        "validation": { "maxLength": 500 }
      },
      {
        "name": "gender",
        "type": "radio",
        "label": "Gender",
        "required": true,
        "options": [
          { "value": "male", "label": "Male" },
          { "value": "female", "label": "Female" },
          { "value": "other", "label": "Other" }
        ]
      },
      {
        "name": "acceptTerms",
        "type": "checkbox",
        "label": "I accept the terms and conditions",
        "required": true
      },
      {
        "name": "subscribeNewsletter",
        "type": "checkbox",
        "label": "Subscribe to newsletter",
        "required": false
      },
      {
        "name": "shareProfile",
        "type": "checkbox",
        "label": "Allow profile to be visible to others",
        "required": false
      }
    ]
  }
  $schema$::jsonb,
  $submit$
  {
    "method": "POST",
    "path": "/api/forms/demo-registration/submit",
    "successMessage": "Form submitted successfully"
  }
  $submit$::jsonb
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  version = EXCLUDED.version,
  status = EXCLUDED.status,
  schema = EXCLUDED.schema,
  submit_config = EXCLUDED.submit_config,
  updated_at = NOW();
