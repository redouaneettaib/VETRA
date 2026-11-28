import { NextResponse } from 'next/server';
import { db } from '../../../lib/prisma';
import { isPreviewMode } from '../../../lib/preview-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const timestamp = new Date().toISOString();

  if (isPreviewMode()) {
    return NextResponse.json(
      {
        status: 'ok',
        mode: 'preview',
        database: 'preview',
        timestamp,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json(
      {
        status: 'ok',
        mode: 'production',
        database: 'connected',
        timestamp,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      {
        status: 'error',
        mode: 'production',
        database: 'unreachable',
        timestamp,
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
