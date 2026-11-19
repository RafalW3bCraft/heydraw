import { NextResponse } from 'next/server';
import { listDraws } from '@/lib/draws';

export const runtime = 'nodejs';

export function GET() {
  return NextResponse.json({ draws: listDraws() });
}
