import { promises as fs } from 'fs'
import path from 'path'
import type { ScheduleData } from './types'

const DATA_PATH = path.join(process.cwd(), 'data', 'schedule.json')

export async function readSchedule(): Promise<ScheduleData> {
  const raw = await fs.readFile(DATA_PATH, 'utf-8')
  return JSON.parse(raw) as ScheduleData
}
