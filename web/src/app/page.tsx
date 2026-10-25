import { fetchBackendHealth, getApiBaseUrl } from '@/lib/api';
import styles from './page.module.css';
import Link from 'next/link';

export default async function Home() {
  let health: Awaited<ReturnType<typeof fetchBackendHealth>> | null = null;
  let healthError: string | null = null;

  try {
    health = await fetchBackendHealth();
  } catch (error) {
    healthError = error instanceof Error ? error.message : 'Backend unreachable';
  }

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <h1>PERN Item Manager — Next.js</h1>
        <p className={styles.intro}>
          Scaffold only. Add SSR and config-driven forms here; config APIs live in{' '}
          <code className={styles.code}>backend/</code>.
        </p>
        <section className={styles.intro}>
          <h2>Backend integration</h2>
          <p>
            API base: <code className={styles.code}>{getApiBaseUrl()}</code>
          </p>
          {health ? (
            <p>
              Health: <strong>{health.status}</strong> — database{' '}
              <strong>{health.database}</strong>
            </p>
          ) : (
            <p role="alert">Health: {healthError} (is Express running on port 5000?)</p>
          )}
        </section>
        <section className={styles.intro}>
          <h2>Forms (SSR)</h2>
          <p>
            <Link href="/forms/demo-registration">Open demo registration form</Link>
          </p>
        </section>
      </main>
    </div>
  );
}
