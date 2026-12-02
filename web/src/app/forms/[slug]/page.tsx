import { notFound } from 'next/navigation';
import DynamicForm from '@/components/DynamicForm';
import { fetchFormBySlug } from '@/lib/api';
import styles from './page.module.css';

type PageProps = {
  params: Promise<{ slug: string }>;
};

export default async function FormBySlugPage({ params }: PageProps) {
  const { slug } = await params;

  let form;
  try {
    form = await fetchFormBySlug(slug);
  } catch (error) {
    if ((error as Error & { status?: number }).status === 404) {
      notFound();
    }
    throw error;
  }

  const { meta } = form.schema;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{meta.title || form.name}</h1>
        {form.description && <p className={styles.description}>{form.description}</p>}
      </header>
      <DynamicForm formSlug={slug} schema={form.schema} />
    </div>
  );
}
