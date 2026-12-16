import { emptyDaily, type Circle, type Daily, type Student } from './domain'
import { QuranSuggestionService, type QuranSuggestion } from './quran/suggestion'
import type { QuranPlanPatch } from './quran/plan'
import type { WizardMode } from './ui'

export const recitationKinds = ['memorization','review'] as const
export type RecitationKind = typeof recitationKinds[number]
export const outcome = {memorization:'memorizationStatus',review:'reviewStatus'} as const

export function prepareRecitation(records: Daily[], studentId: string, date: string, circle: Circle | undefined,
  mode: WizardMode, preset?: Partial<Daily>, student?:Student, schoolPlan?:QuranPlanPatch) {
  const saved = records.find(record=>record.studentId===studentId&&record.date===date)
  const base = saved ?? emptyDaily(studentId,date,circle)
  const draft = {...base,...preset,studentId,date}
  const suggested:RecitationKind[] = []
  const suggestions:Partial<Record<RecitationKind,QuranSuggestion>>={}
  if (mode==='recite'||mode==='review') {
    const service = new QuranSuggestionService({records,studentId,date,circle,studentPlan:student?.quranPlan,
      schoolPlan,established:student?student.quranNewStudent!==true:undefined})
    for (const kind of recitationKinds) {
      if (base[kind].length) {
        draft[kind] = base[kind]
        draft[outcome[kind]] = base[outcome[kind]]
        continue
      }
      if (mode==='review'&&kind==='memorization' || preset?.[kind]!==undefined) continue
      const proposal=service.generateSuggestion(kind,{preferCurrentSchedule:true})
      suggestions[kind]=proposal
      if (!proposal.segments.length) continue
      draft[kind]=proposal.segments
      draft[outcome[kind]]='none'
      suggested.push(kind)
    }
  }
  return {base,draft,suggested,suggestions}
}
