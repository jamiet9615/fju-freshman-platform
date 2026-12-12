'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { GraduationCap, Pencil, Check } from 'lucide-react'
import type { ScheduleData } from '@/lib/types'
import { LINK_CARDS, type LinkCard } from '@/lib/links'
import { AccordionLinks } from './accordion-links'
import { GanttSchedule } from './gantt-schedule'
import { TodoList } from './todo-list'

const fetcher = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error('無法取得最新時程資料')
  return response.json() as Promise<ScheduleData>
}

const LS_CARDS = 'fju-link-cards'

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function FreshmanApp({ initialSchedule }: { initialSchedule: ScheduleData }) {
  const { data: schedule } = useSWR<ScheduleData>('/api/schedule', fetcher, {
    fallbackData: initialSchedule,
    refreshInterval: 60 * 60 * 1000,
  })
  const [isEditing, setIsEditing] = useState(false)

  const current = schedule ?? initialSchedule
  const lastUpdated = new Date(current.updatedAt)

  const [cards, setCards] = useState<LinkCard[]>(LINK_CARDS)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    try {
      const savedCards = localStorage.getItem(LS_CARDS)
      if (savedCards) {
        const parsed: unknown = JSON.parse(savedCards)
        if (Array.isArray(parsed)) setCards(parsed as LinkCard[])
      }
    } catch {
      // Ignore invalid or unavailable browser storage and use the default cards.
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(LS_CARDS, JSON.stringify(cards))
    } catch {
      // Browser storage can be unavailable or full.
    }
  }, [cards, hydrated])

  const updateCard = (id: string, patch: Partial<Pick<LinkCard, 'title' | 'tag' | 'description' | 'buttons'>>) =>
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  const addCard = () =>
    setCards((prev) => [
      ...prev,
      {
        id: newId(),
        title: '新卡片標題',
        tag: '自訂',
        description: '在這裡輸入卡片的介紹文字。',
        buttons: [],
      },
    ])
  const deleteCard = (id: string) => setCards((prev) => prev.filter((c) => c.id !== id))

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 sm:py-10">
      {/* Header */}
      <header className="mx-auto mb-8 flex max-w-[1100px] flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <GraduationCap className="size-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-xl font-black text-primary sm:text-2xl text-balance">
              輔大新生全攻略捷徑
            </h1>
            <p className="text-sm text-muted-foreground">
              {isEditing ? '編輯模式：自訂卡片與連結只儲存在這個瀏覽器' : '點擊下方卡片查看詳細介紹與重要連結'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsEditing((editing) => !editing)}
          aria-pressed={isEditing}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-primary/30 bg-card px-4 py-2 text-sm font-bold text-primary shadow-sm transition-colors hover:bg-primary hover:text-primary-foreground sm:self-auto"
        >
          {isEditing ? <Check className="size-4" aria-hidden /> : <Pencil className="size-4" aria-hidden />}
          {isEditing ? '完成編輯' : '編輯自訂連結'}
        </button>
      </header>

      {/* Layout */}
      <div className="mx-auto grid max-w-[1100px] gap-5 lg:grid-cols-[1fr_320px]">
        <div>
          <AccordionLinks
            cards={cards}
            isEditing={isEditing}
            onUpdateCard={updateCard}
            onAddCard={addCard}
            onDeleteCard={deleteCard}
          />
        </div>
        <aside className="flex flex-col gap-5 lg:sticky lg:top-6 lg:h-fit">
          <GanttSchedule tasks={current.gantt} isAdmin={false} />
          <TodoList todos={current.todos} />
          <p className="px-1 font-mono text-[0.7rem] text-muted-foreground" suppressHydrationWarning>
            資料更新：{lastUpdated.toLocaleDateString('zh-TW')}
            {current.updatedBy === 'ai-agent'
              ? '（AI Agent）'
              : current.updatedBy === 'admin'
                ? '（管理員）'
                : ''}
          </p>
        </aside>
      </div>
    </main>
  )
}
