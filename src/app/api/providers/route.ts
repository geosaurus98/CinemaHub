import { NextResponse } from 'next/server';
import { capabilities, region } from '@/server/providers';

export const dynamic = 'force-dynamic';

/** Tells the client which providers are configured so the UI can degrade to the demo/local data honestly. */
export async function GET() {
  return NextResponse.json({ region: region(), providers: capabilities() });
}
