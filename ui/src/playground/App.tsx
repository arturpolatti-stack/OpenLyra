import { useEffect, useMemo, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import type { RuleId } from '@engine/rulesEngine'
import type { InsightVerdict } from '@engine/calibration'
import type { HistoryEntry, TrustLevel } from '../components'
import { Button } from '../primitives'
import { addDays, mondayOf } from '../lib/format'
import { isQuietWeek } from '../lib/quiet'
import { haptic } from '../lib/haptics'
import { stagger } from '../lib/stagger'
import {
  analyzeCalibrated,
  analyzeFresh,
  firedRules,
  suggestFresh,
  weekChoices,
  type ClassAnswer,
  type FeedbackEntry,
} from './analyze'
import { ClassQuestionsPanel } from './ClassQuestionsPanel'
import { Gallery } from './Gallery'
import { Header, type Mode, type Speed } from './Header'
import { SAMPLE_HISTORY } from './history'
import { Inspector, type View } from './Inspector'
import { Learned, feedbackMessage } from './Learned'
import { Phone } from './Phone'
import { Tokens } from './Tokens'
import { WeekPicker } from './WeekPicker'
import { WhatIfPanel } from './WhatIfPanel'
import { sampleWeeks } from './weeks'

function startMode(): Mode {
  if (typeof location === 'undefined') return 'paper'
  return new URLSearchParams(location.search).get('mode') === 'night' ? 'night' : 'paper'
}

/**
 * The playground's page. It holds everything a visitor changes (the week, the
 * answers, the history, where the phone is) and hands it to the bench: the week
 * picker, the phone, and Under the hood beside it.
 */
export function App() {
  const [weekId, setWeekId] = useState(sampleWeeks[0].id)
  const [speed, setSpeed] = useState<Speed>('1')
  const [mode, setMode] = useState<Mode>(startMode)
  const [replay, setReplay] = useState(0)
  // Where the phone is. The page keeps it, so the panel beside the phone can follow it.
  const [view, setView] = useState<View>({ tab: 'today' })
  const week = sampleWeeks.find(w => w.id === weekId) ?? sampleWeeks[0]
  // What this person has answered so far. It lives in this page only: nothing is stored or sent.
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([])
  // What this person said about the titles Lyra asked about. Also in this page only.
  const [classAnswers, setClassAnswers] = useState<ClassAnswer[]>([])
  // What happened to each insight, on top of a few sample weeks. Also in this page only.
  const [history, setHistory] = useState<HistoryEntry[]>(SAMPLE_HISTORY)
  const [trust, setTrust] = useState<TrustLevel>('tap')
  const { analysis, quieted } = useMemo(
    () => analyzeCalibrated(week.events, feedback, classAnswers),
    [week, feedback, classAnswers],
  )
  const classEffect = useMemo(() => {
    if (!classAnswers.some(a => a.cls)) return undefined
    const without = analyzeCalibrated(
      week.events,
      feedback,
      classAnswers.filter(a => !a.cls),
    ).analysis.insight
    const now = analysis.insight
    return without.ruleId === now.ruleId && without.headline === now.headline
      ? 'The week’s insight stays the same.'
      : 'This changed the week’s insight.'
  }, [week, feedback, classAnswers, analysis])
  const quiet = isQuietWeek(analysis)
  const insight = analysis.insight
  const balance = (id: RuleId) =>
    feedback.reduce((n, f) => (f.ruleId === id ? n + (f.verdict === 'not_useful' ? 1 : -1) : n), 0)
  const feedbackNote = feedbackMessage(insight.ruleId, insight.severity, balance(insight.ruleId))
  const fired = firedRules(analysis)
  const accepted = history.filter(h => h.outcome === 'acted').length
  const insightKey = `${week.id}:${insight.ruleId}:${insight.affectedDate}`
  const monday = mondayOf(analysis.days[0]?.date ?? insight.affectedDate)
  const slots = useMemo(
    () =>
      suggestFresh(
        week.events,
        Array.from({ length: 5 }, (_, i) => addDays(monday, i)),
        30,
      ),
    [week.events, monday],
  )
  // What each week raises before anyone has answered anything.
  const fresh = useMemo(() => new Map(sampleWeeks.map(w => [w.id, analyzeFresh(w.events)])), [])
  // Every week with what the engine finds in it, re-read when an answer quiets a check.
  const choices = useMemo(
    () => weekChoices(sampleWeeks, { id: week.id, analysis }, feedback, fresh, quieted),
    [week.id, analysis, feedback, fresh, quieted],
  )

  const answer = (verdict: InsightVerdict) => {
    haptic('select')
    setFeedback(f => [...f, { ruleId: insight.ruleId, verdict }])
    if (verdict === 'not_useful')
      setHistory(h => [
        ...h,
        {
          id: `wrong-${insightKey}-${h.length}`,
          date: insight.affectedDate,
          headline: insight.headline,
          action: 'You said it wasn’t useful',
          outcome: 'wrong',
        },
      ])
  }
  const applied = () =>
    setHistory(h => [
      ...h.filter(e => e.id !== `fix-${insightKey}`),
      {
        id: `fix-${insightKey}`,
        date: insight.affectedDate,
        headline: insight.headline,
        action: `Confirmed: ${insight.fix}`,
        outcome: 'acted',
      },
    ])
  const undone = () =>
    setHistory(h =>
      h.map(e =>
        e.id === `fix-${insightKey}` ? { ...e, action: 'Undid the change', outcome: 'dismissed' } : e,
      ),
    )

  // Slow motion is one variable: every duration in the system reads --ms.
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.documentElement.style.setProperty('--ms', reduce ? '.001' : speed)
  }, [speed])

  useEffect(() => {
    document.documentElement.dataset.mode = mode
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', mode === 'night' ? '#0e0f11' : '#f6f5f2')
  }, [mode])

  // A new week remounts the phone, so its entrance plays. The tab stays where it was,
  // so two weeks can be compared on the same screen.
  const choose = (id: string) => {
    haptic('select')
    setWeekId(id)
    setClassAnswers([])
    setView(v => ({ tab: v.tab }))
  }

  return (
    <MotionConfig reducedMotion="user">
      <a className="pg-skip" href="#stage">
        Skip to the phone
      </a>
      <Header mode={mode} onMode={setMode} speed={speed} onSpeed={setSpeed} />

      <div className="pg-intro" id="top">
        <h1 className="ly-title pg-hero" {...stagger(0)}>
          Lyra’s components, running on the real rules engine.
        </h1>
        <p className="ly-callout pg-lede" {...stagger(1)}>
          Pick a week. The rules engine runs in your browser. The phone shows the result, and the “Under the
          hood” panel explains it. Nothing is stored or sent.
        </p>
      </div>

      <main className="pg-main">
        <section id="explore" aria-labelledby="explore-title" className="pg-explore">
          <h2 id="explore-title" className="ly-visually-hidden">
            Explore
          </h2>
          <div className="pg-bench">
            <WeekPicker weeks={choices} value={week.id} onChange={choose} />

            <div className="pg-stage" id="stage">
              <Phone
                key={`${week.id}-${replay}`}
                view={view}
                onView={setView}
                analysis={analysis}
                quiet={quiet}
                fired={fired}
                slots={slots}
                history={history}
                accepted={accepted}
                trust={trust}
                onTrust={setTrust}
                onApply={applied}
                onUndo={undone}
                onFeedback={answer}
                feedbackNote={feedbackNote}
              />
              <Button kind="text" size="s" onClick={() => setReplay(r => r + 1)}>
                Play the entrance again
              </Button>
            </div>

            <Inspector
              view={view}
              onView={setView}
              analysis={analysis}
              quiet={quiet}
              quietedHere={
                quiet && !isQuietWeek(fresh.get(week.id)!) ? fresh.get(week.id)!.insight.ruleId : undefined
              }
              fired={fired}
              history={history}
              trust={trust}
              slots={slots}
              learned={
                <Learned quieted={quieted} answers={feedback.length} onReset={() => setFeedback([])} />
              }
              questions={
                <ClassQuestionsPanel
                  events={week.events}
                  answers={classAnswers}
                  onAnswer={(question, cls) => setClassAnswers(a => [...a, { question, cls }])}
                  onForget={() => setClassAnswers([])}
                  effect={classEffect}
                />
              }
              assistant={<WhatIfPanel key={week.id} events={week.events} slots={week.whatIf} />}
            />
          </div>
        </section>

        <Gallery />
        <Tokens />
      </main>
    </MotionConfig>
  )
}
