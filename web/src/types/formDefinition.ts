export type FormFieldOption = {
  value: string;
  label: string;
};

export type FormField = {
  name: string;
  type: string;
  label: string;
  required?: boolean;
  placeholder?: string;
  options?: FormFieldOption[];
  validation?: Record<string, unknown>;
};

export type FormSchema = {
  meta: {
    title: string;
    submitButtonLabel?: string;
  };
  fields: FormField[];
};

export type SubmitConfig = {
  method?: string;
  path?: string;
  successMessage?: string;
};

export type FormDefinition = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  version: number;
  status: string;
  schema: FormSchema;
  submit_config: SubmitConfig | null;
  created_at: string;
  updated_at: string;
};
