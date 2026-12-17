import { NextResponse } from 'next/server';
import { getCurrentUser, isSameOrigin } from '@/lib/auth';
import { deleteTask, getTask, patchTask } from '@/lib/db';
import { rateLimitWrites } from '@/lib/rate-limit';
import { InputError, parseTaskPatch, readJsonBody } from '@/lib/task-validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

function unauthorized() {
  return NextResponse.json({ error: 'Please sign in to see your tasks.' }, { status: 401, headers: NO_STORE });
}

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await context.params;
  const task = await getTask(user.sub, id);
  if (!task) return NextResponse.json({ error: 'Task not found.' }, { status: 404, headers: NO_STORE });
  return NextResponse.json({ task }, { headers: NO_STORE });
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'This request is not allowed.' }, { status: 403, headers: NO_STORE });
  }
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const limited = await rateLimitWrites(user.sub);
  if (limited) return limited;

  const { id } = await context.params;

  try {
    const current = await getTask(user.sub, id);
    if (!current) return NextResponse.json({ error: 'Task not found.' }, { status: 404, headers: NO_STORE });

    const body = await readJsonBody(request);
    const patch = parseTaskPatch(body);

    if (
      patch.reminderAt &&
      patch.reminderAt !== current.reminderAt &&
      new Date(patch.reminderAt).getTime() <= Date.now()
    ) {
      return NextResponse.json(
        { error: 'Reminder time must be in the future.' },
        { status: 400, headers: NO_STORE },
      );
    }

    const task = await patchTask(user.sub, id, patch);
    if (!task) return NextResponse.json({ error: 'Task not found.' }, { status: 404, headers: NO_STORE });
    return NextResponse.json({ task }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof InputError) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE });
    }
    console.error('PATCH /api/tasks/[id] failed', error);
    return NextResponse.json({ error: 'Could not update the task.' }, { status: 500, headers: NO_STORE });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'This request is not allowed.' }, { status: 403, headers: NO_STORE });
  }
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const limited = await rateLimitWrites(user.sub);
  if (limited) return limited;

  const { id } = await context.params;
  const removed = await deleteTask(user.sub, id);
  if (!removed) return NextResponse.json({ error: 'Task not found.' }, { status: 404, headers: NO_STORE });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
