import { validateSegments, type Segment } from '../domain'
import { quranLayout, type VerseAddress } from './layout'

export const pageTargets = {quarterPage:3.75,halfPage:7.5,threeQuarterPage:11.25,fullPage:15,twoPages:30} as const
export type QuranAmount = {unit:keyof typeof pageTargets | 'surah'} | {unit:'lines'|'verses'|'custom';value:number}
export type QuranPlan = {
  memorization:QuranAmount; review:QuranAmount; direction:'descending'|'ascending'
  shortSurahs:boolean; detectMissing:boolean; automatic:boolean; flexibility:number; intervals:number[]
}
export type QuranPlanPatch = Partial<QuranPlan>
export type DeferredPortion = {segments:Segment[]; until:string}
export type StudentQuranPlan = QuranPlanPatch & {start?:VerseAddress; prior?:Segment[]; deferred?:DeferredPortion[]}
export const defaultQuranPlan:QuranPlan = {
  memorization:{unit:'halfPage'}, review:{unit:'fullPage'}, direction:'descending',
  shortSurahs:true, detectMissing:true, automatic:true, flexibility:20, intervals:[1,3,7,14,30],
}
export const resolvedPlan = (school?:QuranPlanPatch, circle?:QuranPlanPatch, student?:StudentQuranPlan):QuranPlan =>
  ({...defaultQuranPlan,...school,...circle,...student})

const invalid = () => { throw new Error('تحقق من إعدادات المسار الذكي') }
function numberIn(value:unknown,min:number,max:number,integer=false) {
  if (typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||integer&&!Number.isInteger(value)) return invalid()
  return value
}
function object(value:unknown):Record<string,unknown> {
  if (!value||typeof value!=='object'||Array.isArray(value)) return invalid()
  return value as Record<string,unknown>
}

export function validateAmount(raw:unknown):QuranAmount {
  const {unit,value}=object(raw)
  if (unit==='surah') return {unit}
  if (typeof unit==='string'&&Object.hasOwn(pageTargets,unit)) return {unit:unit as keyof typeof pageTargets}
  if (unit==='lines'||unit==='custom') return {unit,value:numberIn(value,0.25,60)}
  if (unit==='verses') return {unit,value:numberIn(value,1,150,true)}
  return invalid()
}

export function validatePlan(raw:unknown,allowStudent=false):StudentQuranPlan {
  const value=object(raw), plan:StudentQuranPlan={}
  for (const key of ['memorization','review'] as const) if (value[key]!==undefined) plan[key]=validateAmount(value[key])
  if (value.direction!==undefined) {
    if (value.direction!=='ascending'&&value.direction!=='descending') return invalid()
    plan.direction=value.direction
  }
  for (const key of ['shortSurahs','detectMissing','automatic'] as const) {
    if (value[key]===undefined) continue
    if (typeof value[key]!=='boolean') return invalid()
    plan[key]=value[key]
  }
  if (value.flexibility!==undefined) plan.flexibility=numberIn(value.flexibility,0,50,true)
  if (value.intervals!==undefined) {
    if (!Array.isArray(value.intervals)||!value.intervals.length||value.intervals.length>12) return invalid()
    plan.intervals=[...new Set(value.intervals.map(item=>numberIn(item,1,365,true)))].sort((a,b)=>a-b)
  }
  if (allowStudent&&value.start!==undefined) {
    const start=object(value.start)
    plan.start={surah:numberIn(start.surah,1,114,true),verse:numberIn(start.verse,1,286,true)}
    if (quranLayout.index(plan.start)===undefined) return invalid()
  }
  if (allowStudent&&value.prior!==undefined) plan.prior=validateSegments(value.prior)
  return plan
}
