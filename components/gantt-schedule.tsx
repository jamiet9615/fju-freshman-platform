'use client'

import { useEffect, useState } from 'react'
import { Zap, Plus, X, Pencil, Save, Clock } from 'lucide-react'
import type { GanttTask } from '@/lib/types'
import { computeGantt, formatRange } from '@/lib/date-utils'
import { cn } from '@/lib/utils'

function GanttRow({
  task,
  isAdmin,
  onDelete,
  onUpdate,
}: {
  task: GanttTask
  isAdmin: boolean
  onDelete: (id: string) => void
  onUpdate?: (id: string, updatedTask: Partial<GanttTask>) => void
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [draftLabel, setDraftLabel] = useState(task.label)
  const [draftStart, setDraftStart] = useState(task.start)
  const [draftEnd, setDraftEnd] = useState(task.end)

  // ✅ 防崩潰修復：使用 isMounted 確保 SSR 與 Client 渲染完全一致
  const [isMounted, setIsMounted] = useState(false)
  const [now, setNow] = useState<Date>(() => new Date())

  useEffect(() => {
    setIsMounted(true)
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])

  // 如果還在 SSR 伺服器端，先固定使用初始時間，避免前後端 HTML 不一致
  const c = computeGantt(task, isMounted ? now : new Date(task.start))
  const isUrgent = c.status === 'danger' || c.status === 'warn'

  const handleSave = () => {
    if (!onUpdate || !draftLabel.trim() || !draftStart || !draftEnd) return
    onUpdate(task.id, {
      label: draftLabel.trim(),
      start: draftStart,
      end: draftEnd,
    })
    setIsEditing(false)
  }

  const handleDeleteClick = () => {
    if (!onDelete) return
    onDelete(task.id)
  }

  // 🔽 編輯模式 UI
  if (isEditing) {
    return (
      <li className="flex flex-col gap-2 rounded-lg border border-primary/30 bg-card p-3 shadow-sm">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-bold text-muted-foreground">任務名稱</label>
          <input
            type="text"
            value={draftLabel}
            onChange={(e) => setDraftLabel(e.target.value)}
            placeholder="例如: 選課時間"
            className="rounded-md border border-input bg-background px-3 py-1.5 text-sm font-bold text-foreground focus:ring-1 focus:ring-primary"
          />
        </div>
        <div className="flex gap-2">
          <label className="flex-1 text-xs text-muted-foreground">
            開始日期
            <input
              type="date"
              value={draftStart}
              onChange={(e) => setDraftStart(e.target.value)}
              className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
            />
          </label>
          <label className="flex-1 text-xs text-muted-foreground">
            結束日期
            <input
              type="date"
              value={draftEnd}
              onChange={(e) => setDraftEnd(e.target.value)}
              className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
            />
          </label>
        </div>
        <div className="flex justify-end gap-2 mt-1.5">
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-bold text-muted-foreground hover:bg-muted"
          >
            <X className="size-3.5" />
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90"
          >
            <Save className="size-3.5" />
            儲存修改
          </button>
        </div>
      </li>
    )
  }

  // 🔽 顯示模式 UI
  return (
    <li className="rounded-lg border-2 border-border/80 bg-muted/30 p-3 shadow-sm transition-all hover:border-primary/40 hover:bg-muted/50">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {/* 狀態標籤 (Badge) */}
          <span
            className={cn('rounded-md px-2 py-0.5 text-xs font-bold border', {
              'bg-emerald-500/15 text-emerald-600 border-emerald-500/30 dark:text-emerald-400': c.status === 'safe' || c.status === 'active',
              'bg-amber-500/15 text-amber-600 border-amber-500/30 dark:text-amber-400': c.status === 'warn',
              'bg-red-500/15 text-red-600 border-red-500/30 dark:text-red-400': c.status === 'danger',
              'bg-muted text-muted-foreground border-border': c.status === 'upcoming' || c.status === 'ended',
            })}
          >
            {c.statusLabel}
          </span>

          <span className="text-sm font-bold text-foreground">
            {task.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[0.7rem] text-muted-foreground">
            {formatRange(task)}
          </span>
          {isAdmin && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                aria-label={`編輯 ${task.label}`}
                className="inline-flex items-center gap-1 rounded-md bg-accent/50 px-1.5 py-0.5 text-[0.7rem] font-bold text-accent-foreground transition-colors hover:bg-accent"
              >
                <Pencil className="size-3" aria-hidden />
                編輯
              </button>
              <button
                type="button"
                onClick={handleDeleteClick}
                aria-label={`刪除 ${task.label}`}
                className="inline-flex items-center gap-1 rounded-md bg-destructive/10 px-1.5 py-0.5 text-[0.7rem] font-bold text-destructive transition-colors hover:bg-destructive hover:text-destructive-foreground"
              >
                <X className="size-3" aria-hidden />
                刪除
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 彩色進度條 Track */}
      <div
        className="relative h-2.5 w-full overflow-hidden rounded-full bg-border/60"
        role="progressbar"
        aria-valuenow={c.progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={cn('absolute inset-y-0 left-0 transition-all duration-500 rounded-full', {
            'bg-emerald-500': c.status === 'safe' || c.status === 'active',
            'bg-amber-500': c.status === 'warn',
            'bg-red-500': c.status === 'danger',
            'bg-muted-foreground/30': c.status === 'upcoming' || c.status === 'ended',
          })}
          style={{ width: `${c.progress}%` }}
        />
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span className={cn('font-bold', isUrgent && 'text-red-500')}>
          {c.statusLabel}
        </span>
        <span className="font-bold text-foreground font-mono">
          {c.progress} %
        </span>
      </div>
    </li>
  )
}

export function GanttSchedule({
  tasks = [],
  isAdmin,
  onAdd,
  onDelete,
  onUpdate,
}: {
  tasks?: GanttTask[]
  isAdmin: boolean
  onAdd?: (label: string, start: string, end: string) => void
  onDelete?: (id: string) => void
  onUpdate?: (id: string, updatedTask: Partial<GanttTask>) => void
}) {
  const [newLabel, setNewLabel] = useState('')
  const [newStart, setNewStart] = useState('')
  const [newEnd, setNewEnd] = useState('')
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const intervalId = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(intervalId)
  }, [])

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (onAdd && newLabel.trim() && newStart && newEnd) {
      // ✅ 正確：拆開成三個獨立參數傳給父層
      onAdd(newLabel.trim(), newStart, newEnd)
      setNewLabel('')
      setNewStart('')
      setNewEnd('')
    }
  }

  return (
    <section id="gantt" className="relative flex flex-col justify-between space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm transition-all">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Zap className="size-5 text-primary" />
          <h3 className="text-base font-black text-foreground">任務時程管制</h3>
        </div>
      </div>

      {isAdmin && onAdd && (
        <form onSubmit={handleAdd} className="rounded-lg border-2 border-dashed border-border p-3 space-y-3 bg-muted/20">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold text-muted-foreground">新增任務名稱</label>
            <input
              type="text"
              placeholder="例如: 全人課程志願填選"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="rounded-md border border-input bg-background px-3 py-1.5 text-sm font-bold text-foreground placeholder:font-normal"
            />
          </div>
          <div className="flex gap-2">
            <label className="flex-1 text-xs text-muted-foreground">
              開始日期
              <input
                type="date"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
              />
            </label>
            <label className="flex-1 text-xs text-muted-foreground">
              結束日期
              <input
                type="date"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
              />
            </label>
          </div>
          <button
            type="submit"
            className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-colors hover:opacity-90"
          >
            <Plus className="size-4" />
            新增時程任務
          </button>
        </form>
      )}

      {/* 自動排序與渲染列表 */}
      {(() => {
        const safeTasks = Array.isArray(tasks) ? tasks : []
        const sortedTasks = [...safeTasks].sort((a, b) => {
          const aStart = new Date(a.start)
          const aEnd = new Date(a.end)
          const bStart = new Date(b.start)
          const bEnd = new Date(b.end)

          const aOngoing = now >= aStart && now <= aEnd
          const bOngoing = now >= bStart && now <= bEnd

          // 1. 進行中排最前面
          if (aOngoing && !bOngoing) return -1
          if (!aOngoing && bOngoing) return 1

          // 2. 都在進行中：越早結束的排越前面
          if (aOngoing && bOngoing) {
            return aEnd.getTime() - bEnd.getTime()
          }

          // 3. 尚未開始或已結束：依開始時間排序（越近越靠前）
          return aStart.getTime() - bStart.getTime()
        })

        return (
          <ul className="flex flex-col gap-2.5">
            {sortedTasks.map((t) => (
              <GanttRow
                key={t.id}
                task={t}
                isAdmin={isAdmin}
                onDelete={onDelete ?? (() => {})}
                onUpdate={onUpdate}
              />
            ))}
          </ul>
        )
      })()}
    </section>
  )
}
