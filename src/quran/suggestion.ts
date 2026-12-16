import { assignmentFor, nextCircleDate, type Circle, type Daily, type Segment } from '../domain'
import { quranLayout, type VerseAddress } from './layout'
import { resolvedPlan, type QuranAmount, type QuranPlan, type QuranPlanPatch, type StudentQuranPlan } from './plan'
import { quranSegments, type QuranPortion } from './segment-engine'
import { missingSegments, revisionDue, studentProgress, type StudentQuranCoverage } from './progress'

export type SuggestionMode = 'memorization'|'review'
export type QuranSuggestion = QuranPortion & {
  missing:Segment[]; manualReason?:'layout-unavailable'|'start-unknown'; fromSchedule?:boolean
}
type Inputs = {
  studentId:string; date:string; records:Daily[]; circle?:Circle; schoolPlan?:QuranPlanPatch; studentPlan?:StudentQuranPlan
  established?:boolean; draft?:Daily
}
type Options = {
  amount?:QuranAmount; preferCurrentSchedule?:boolean; ignoreMissing?:boolean; manual?:boolean; existing?:Segment[];
  start?:VerseAddress; extra?:boolean
}

const compareKnown = (coverage:StudentQuranCoverage,plan:QuranPlan,date:string,left:number,right:number) => {
  const a=coverage.at(left),b=coverage.at(right)
  return revisionDue(a,plan,date).localeCompare(revisionDue(b,plan,date))
    || (a.lastReviewed??'').localeCompare(b.lastReviewed??'')
    || (b.lastApproved??'').localeCompare(a.lastApproved??'')
    || left-right
}

export class SmartReviewEngine {
  sequence(coverage:StudentQuranCoverage,plan:QuranPlan,date:string,exclude:Set<number>,start?:number) {
    const learned=[...coverage.entries].filter(([index,value])=>value.memorized&&!exclude.has(index)).map(([index])=>index)
    if (start!==undefined) return learned.filter(index=>index>=start).sort((a,b)=>a-b)
    return learned.sort((a,b)=>compareKnown(coverage,plan,date,a,b))
  }

  suggest(learned:number[],amount:QuranAmount,plan:QuranPlan,remaining?:number) {
    const enough=amount.unit!=='surah'&&quranSegments.measure(learned,amount)<(remaining??quranSegments.target(amount))
    if (enough) return quranSegments.describe(learned.sort((a,b)=>a-b), learned.length?['review-due']:[])
    const portion=quranSegments.portion(learned,amount,plan,'review-due',remaining)
    portion.segments=quranLayout.ranges([...quranLayout.indices(portion.segments)].sort((a,b)=>a-b))
    return portion
  }
}

export class QuranSuggestionService {
  private readonly review = new SmartReviewEngine()
  readonly plan:QuranPlan
  readonly route:number[]
  readonly progress:StudentQuranCoverage
  readonly gaps:number[]

  constructor(readonly inputs:Inputs) {
    this.plan=resolvedPlan(inputs.schoolPlan,inputs.circle?.quranPlan,inputs.studentPlan)
    this.route=quranSegments.route(this.plan.direction)
    this.progress=studentProgress.build(inputs.records,inputs.studentId,inputs.date,inputs.studentPlan,this.route,inputs.draft,inputs.established)
    this.gaps=missingSegments.detectMissingSegments(this.progress,this.route)
  }

  detectMissingSegments(studentId:string) {
    if (studentId!==this.inputs.studentId) return []
    return quranLayout.ranges(this.gaps)
  }

  generateSuggestion(mode:SuggestionMode,options:Options={}):QuranSuggestion {
    const empty={...quranSegments.describe([]),missing:[]}
    if (!quranLayout.available) return {...empty,manualReason:'layout-unavailable'}
    if (!this.plan.automatic&&!options.manual) return empty
    const amount=options.amount??this.plan[mode]
    const excluded=new Set(quranLayout.indices(options.existing??[]))
    const start=options.start ? quranLayout.index(options.start) : undefined
    if(options.start&&start===undefined)return empty
    const missing=this.plan.detectMissing?this.detectMissingSegments(this.inputs.studentId):[]
    const used=quranSegments.measure([...excluded],amount)
    const target=quranSegments.target(amount)
    const override=excluded.size>0&&used>=target
    if (override&&!options.extra) return {...empty,missing}
    const remainder=override||!excluded.size||amount.unit==='surah'?undefined:Math.max(0.01,target-used)
    const eligible=(index:number)=>!excluded.has(index)&&!this.progress.memorized(index)&&this.progress.at(index).status!=='DEFERRED'
    const gaps=new Set(this.plan.detectMissing?this.gaps:[])
    if (options.preferCurrentSchedule&&start===undefined&&!options.existing?.length) {
      const record=assignmentFor(this.inputs.records,this.inputs.studentId,this.inputs.date)
      const scheduled=mode==='memorization'?record?.nextMemorization:record?.nextReview
      if (scheduled?.length) {
        const indices=[...quranLayout.indices(scheduled)].filter(index=>
          mode==='review'?this.progress.memorized(index):eligible(index)
            &&(!gaps.size||gaps.has(index)!==Boolean(options.ignoreMissing)))
        if (indices.length) return {...quranSegments.describe(indices),missing,fromSchedule:true}
      }
    }
    if (mode==='review') {
      const sequence=this.review.sequence(this.progress,this.plan,this.inputs.date,excluded,start)
      const result=this.review.suggest(sequence,amount,this.plan,remainder)
      return {...result,missing,overPlan:override}
    }
    const enrolled=this.progress.knownStart
    const anchor=start??enrolled
    if (anchor===undefined) return {...empty,missing,manualReason:'start-unknown'}
    const gap=(!options.ignoreMissing&&start===undefined?[...gaps]:[]).filter(eligible)
    const continuation=this.route.slice(this.route.indexOf(anchor)).filter(eligible)
    const sequence=gap.length ? gap : options.ignoreMissing ? continuation.filter(index=>!gaps.has(index)) : continuation
    const result=quranSegments.portion(sequence,amount,this.plan,gap.length?'gap':'continue',remainder)
    return {...result,missing,overPlan:override}
  }
}

export class NextSessionPlanner {
  constructor(private readonly inputs:Inputs) {}

  preview(draft:Daily,option:{memorization?:QuranAmount;review?:QuranAmount;date?:string;ignoreMissing?:boolean;manual?:boolean}={}) {
    let nextDate=option.date
    if (!nextDate) {
      try { nextDate=nextCircleDate(draft.date,this.inputs.circle) } catch { nextDate='' }
    }
    const service=new QuranSuggestionService({...this.inputs,draft,date:nextDate||draft.date})
    const memorization=service.generateSuggestion('memorization',{amount:option.memorization,ignoreMissing:option.ignoreMissing,manual:option.manual,preferCurrentSchedule:true})
    const review=service.generateSuggestion('review',{amount:option.review,manual:option.manual,preferCurrentSchedule:true})
    return {nextDate,memorization,review}
  }

  nextDates(after:string,count=3) {
    const dates:string[]=[]
    for(let index=0;index<count;index++) {
      try { after=nextCircleDate(after,this.inputs.circle) } catch { break }
      dates.push(after)
    }
    return dates
  }
}
