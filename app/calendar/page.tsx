import { CalendarView } from '@/components/CalendarView';

interface CalendarPageProps {
  searchParams: Promise<{ date?: string | string[] }>;
}

export default async function CalendarPage({ searchParams }: CalendarPageProps) {
  const params = await searchParams;
  const initialDate = typeof params.date === 'string' ? params.date : undefined;
  return <CalendarView initialDate={initialDate} />;
}
