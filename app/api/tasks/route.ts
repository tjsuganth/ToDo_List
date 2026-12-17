import { NextResponse } from 'next/server';
import { getCurrentUser, isSameOrigin } from '@/lib/auth';
import { createTask, listTasks } from '@/lib/db';
import { rateLimitWrites } from '@/lib/rate-limit';
import { InputError, parseNewTask, readJsonBody } from '@/lib/task-validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

function unauthorized() {
  return NextResponse.json({ error: 'Please sign in to see your tasks.' }, { status: 401, headers: NO_STORE });
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status') ?? 'all';
  const search = (searchParams.get('search') ?? '').trim().toLowerCase();
  const category = searchParams.get('category');
  const priority = searchParams.get('priority');

  let tasks = await listTasks(user.sub);

  if (status === 'pending') tasks = tasks.filter((task) => !task.completed);
  if (status === 'completed') tasks = tasks.filter((task) => task.completed);
  if (search) {
    tasks = tasks.filter(
      (task) =>
        task.title.toLowerCase().includes(search) || task.description.toLowerCase().includes(search),
    );
  }
  if (category) tasks = tasks.filter((task) => task.category === category);
  if (priority) tasks = tasks.filter((task) => task.priority === priority);

  return NextResponse.json({ tasks }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'This request is not allowed.' }, { status: 403, headers: NO_STORE });
  }
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const limited = await rateLimitWrites(user.sub);
  if (limited) return limited;

  try {
    const body = await readJsonBody(request);
    const input = parseNewTask(body);
    const task = await createTask(user.sub, input);
    return NextResponse.json({ task }, { status: 201, headers: NO_STORE });
  } catch (error) {
    if (error instanceof InputError) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE });
    }
    console.error('POST /api/tasks failed', error);
    return NextResponse.json({ error: 'Could not create the task.' }, { status: 500, headers: NO_STORE });
  }
}
