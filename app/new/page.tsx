import { TaskForm } from '@/components/TaskForm';

interface NewTaskPageProps {
  searchParams: Promise<{ date?: string | string[] }>;
}

export default async function NewTaskPage({ searchParams }: NewTaskPageProps) {
  const params = await searchParams;
  const initialDate = typeof params.date === 'string' ? params.date : undefined;
  return <TaskForm mode="create" initialDate={initialDate} />;
}
