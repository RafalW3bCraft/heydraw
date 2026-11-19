import { NextResponse } from 'next/server';
import { DrawError, joinDraw } from '@/lib/draws';

export const runtime = 'nodejs';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Please enter a valid display name.' }, { status: 400 });
  }

  if (
    typeof body !== 'object' ||
    body === null ||
    !('displayName' in body) ||
    typeof body.displayName !== 'string'
  ) {
    return NextResponse.json({ error: 'Please enter a valid display name.' }, { status: 400 });
  }

  const displayName = body.displayName.trim();
  if (displayName.length < 2 || displayName.length > 40) {
    return NextResponse.json(
      { error: 'Your display name must be between 2 and 40 characters.' },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json({ draw: joinDraw(id, displayName) });
  } catch (error) {
    if (error instanceof DrawError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
