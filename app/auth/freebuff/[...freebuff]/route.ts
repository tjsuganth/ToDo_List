import { getFreebuffAuth } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: Request): Promise<Response> {
  const auth = getFreebuffAuth();
  if (!auth) return new Response('Not found', { status: 404 });
  return auth.handlers.GET(request);
}

export { handle as GET, handle as POST };
