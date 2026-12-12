import { NextResponse } from 'next/server'
import { readSchedule } from '@/lib/schedule-store'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const data = await readSchedule()
    return NextResponse.json(data)
  } catch (err) {
    console.log('[v0] schedule GET error:', (err as Error).message)
    return NextResponse.json({ error: 'Failed to read schedule' }, { status: 500 })
  }
}
