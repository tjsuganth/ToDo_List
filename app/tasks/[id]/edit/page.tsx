import { TaskForm } from '@/components/TaskForm';

interface EditTaskPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditTaskPage({ params }: EditTaskPageProps) {
  const { id } = await params;
  return <TaskForm mode="edit" taskId={id} />;
}
