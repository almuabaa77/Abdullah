import { assignmentFor, dayOffset, type Daily, type Segment } from '../domain'
import { QuranLayoutService, quranLayout } from './layout'
import type { QuranPlan, StudentQuranPlan } from './plan'

export type CoverageStatus = 'NOT_STARTED'|'PARTIAL'|'COMPLETED'|'NEEDS_REPEAT'|'DEFERRED'|'UNKNOWN'
export type QuranCoverageEntry = {
  status:CoverageStatus; memorized:boolean; lastApproved?:string; lastReviewed?:string; reviewCount:number
  note?:string; evaluation?:'complete'|'partial'; source?:'approved-record'|'import'|'teacher'
}
export class StudentQuranCoverage {
  constructor(readonly studentId:string,readonly entries:ReadonlyMap<number,QuranCoverageEntry>,readonly knownStart?:number,private readonly unknownEarlier:ReadonlySet<number>=new Set()) {}

  at(index:number):QuranCoverageEntry {
    return this.entries.get(index)??{status:this.knownStart===undefined||this.unknownEarlier.has(index)?'UNKNOWN':'NOT_STARTED',memorized:false,reviewCount:0}
  }

  memorized(index:number) { return this.at(index).memorized }
}

const outcome = {memorization:'memorizationStatus',review:'reviewStatus'} as const
const hasResult = (row:Daily,kind:'memorization'|'review') => row[outcome[kind]]==='complete'||row[outcome[kind]]==='partial'
const dayAndVersion = (left:Daily,right:Daily) => left.date.localeCompare(right.date)||(left.version??0)-(right.version??0)

export class StudentProgressService {
  constructor(readonly layout:QuranLayoutService=quranLayout) {}

  daily(records:readonly Daily[],studentId:string,date:string,draft?:Daily) {
    const ordered=records.filter(row=>row.studentId===studentId&&row.date<=date).sort(dayAndVersion)
    const days=new Map(ordered.map(row=>[row.date,row]))
    if (draft?.studentId===studentId&&draft.date<=date) days.set(draft.date,draft)
    return [...days.values()].sort(dayAndVersion)
  }

  build(records:readonly Daily[],studentId:string,date:string,plan:StudentQuranPlan|undefined,route:readonly number[],draft?:Daily,established?:boolean) {
    const days=this.daily(records,studentId,date,draft)
    const entries=new Map<number,QuranCoverageEntry>()
    for (const index of this.layout.indices(plan?.prior??[])) {
      entries.set(index,{status:'COMPLETED',memorized:true,reviewCount:0,source:'teacher'})
    }
    const get=(index:number):QuranCoverageEntry=>entries.get(index)??{status:'NOT_STARTED',memorized:false,reviewCount:0}
    for (const day of days) {
      const source=day.historicalImport?'import' as const:'approved-record' as const
      if (hasResult(day,'memorization')&&day.memorization.length) {
        // The saved range is what the teacher heard. “Partial” describes the session
        // against its assignment and does not erase the verses that were confirmed.
        for (const index of new Set(this.layout.indices(day.memorization))) {
          const old=get(index)
          entries.set(index,{...old,status:old.status==='NEEDS_REPEAT'&&day.memorizationStatus==='partial'?'NEEDS_REPEAT':'COMPLETED',memorized:true,lastApproved:day.date,
            evaluation:day.memorizationStatus==='partial'?'partial':'complete',note:day.note||old.note,source})
        }
        if (day.memorizationStatus==='partial') {
          const assigned=assignmentFor(days,studentId,day.date)
          for (const index of this.layout.indices(assigned?.nextMemorization??[])) {
            const old=get(index)
            if (!old.memorized) entries.set(index,{...old,status:'PARTIAL',source})
          }
        }
      }
      if (hasResult(day,'review')) {
        for (const index of new Set(this.layout.indices(day.review))) {
          const old=get(index)
          const weak=day.reviewStatus==='partial'
          entries.set(index,{...old,status:weak?'NEEDS_REPEAT':old.memorized?'COMPLETED':'UNKNOWN',lastReviewed:day.date,
            reviewCount:old.reviewCount+1,evaluation:weak?'partial':'complete',note:day.note||old.note,source})
        }
      }
    }
    const explicit=plan?.start ? this.layout.index(plan.start) : undefined
    const inferred=route.find(index=>entries.get(index)?.memorized)
    const defaultStart=established===false||established===undefined&&!days.length?route[0]:undefined
    const first=explicit??(established===false?defaultStart:inferred??defaultStart)
    for (const item of plan?.deferred??[]) {
      if (item.until<=date) continue
      for (const index of this.layout.indices(item.segments)) {
        const old=get(index)
        if (!old.memorized) entries.set(index,{...old,status:'DEFERRED'})
      }
    }
    return new StudentQuranCoverage(studentId,entries,first,new Set(first===undefined?[]:route.slice(0,route.indexOf(first))))
  }
}

export class MissingSegmentsDetector {
  detectMissingSegments(coverage:StudentQuranCoverage,route:readonly number[]) {
    const cursor=coverage.knownStart===undefined?-1:route.indexOf(coverage.knownStart)
    const furthest=route.findLastIndex(index=>coverage.memorized(index))
    if (cursor<0||furthest<=cursor) return []
    return route.slice(cursor,furthest).filter(index=>!coverage.memorized(index)&&coverage.at(index).status!=='DEFERRED')
  }
}

export const studentProgress = new StudentProgressService()
export const missingSegments = new MissingSegmentsDetector()

export function revisionDue(row:QuranCoverageEntry,plan:QuranPlan,date:string) {
  if (row.status==='NEEDS_REPEAT') return '0000-00-00'
  const last=row.lastReviewed??row.lastApproved
  if (!last) return date
  const interval=plan.intervals[Math.min(Math.max(0,row.reviewCount),plan.intervals.length-1)]
  return dayOffset(last,interval)
}
