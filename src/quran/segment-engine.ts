import type { Segment } from '../domain'
import { QuranLayoutService, quranLayout } from './layout'
import { pageTargets, type QuranAmount, type QuranPlan } from './plan'

export type SuggestionReason = 'continue'|'short-surah'|'avoid-tail'|'long-ayah'|'gap'|'review-due'|'above-plan'
export type QuranPortion = { segments:Segment[]; lines:number; verses:number; reasons:SuggestionReason[]; overPlan?:boolean }
const epsilon=0.00001

export class QuranSegmentEngine {
  constructor(readonly layout:QuranLayoutService=quranLayout) {}

  route(direction:QuranPlan['direction']) {
    const chapters=direction==='descending'?[...this.layout.chapters].reverse():this.layout.chapters
    return chapters.flatMap(s=>Array.from({length:s.count},(_,i)=>this.layout.offsets[s.id-1]+i))
  }

  target(amount:QuranAmount) {
    if ('value' in amount) return amount.value
    return amount.unit==='surah'?Infinity:pageTargets[amount.unit]
  }

  measure(indices:readonly number[], amount:QuranAmount) {
    return amount.unit==='verses'?indices.length:indices.reduce((sum,index)=>sum+this.layout.ayahs[index].amount,0)
  }

  describe(indices:readonly number[],reasons:SuggestionReason[]=[]):QuranPortion {
    return {segments:this.layout.ranges(indices),lines:indices.reduce((total,index)=>total+this.layout.ayahs[index].amount,0),
      verses:indices.length,reasons:[...new Set(reasons)]}
  }

  choose(sequence:readonly number[],amount:QuranAmount, plan:Pick<QuranPlan,'flexibility'|'shortSurahs'>,
    remaining?:number, lookahead=true):number[] {
    if (!this.layout.available||!sequence.length) return []
    const first=this.layout.ayahs[sequence[0]]
    if (amount.unit==='surah') {
      const end=sequence.findIndex(index=>this.layout.ayahs[index].surah!==first.surah)
      return sequence.slice(0,end<0?sequence.length:end)
    }
    const tolerance=plan.flexibility/100
    const isVerses=amount.unit==='verses'
    const weight=(index:number)=>isVerses?1:this.layout.ayahs[index].amount
    const pageNumber=first.lines[0].page
    const page=this.layout.pageAyahs.get(pageNumber)
    let target=remaining??this.target(amount)
    if (remaining===undefined&&(amount.unit==='fullPage'||amount.unit==='halfPage')
      &&page?.[0]===first.index&&page.every((index,position)=>index===sequence[position])) {
      if(amount.unit==='fullPage') return [...page]
      if(this.layout.ayahs[page.at(-1)!].surah===first.surah)target=(this.layout.pageLines.get(pageNumber)??15)/2
    }
    if (!isVerses&&first.amount>=target-epsilon) return [first.index]
    const sizes=[0]
    const upper=target*(1+tolerance)
    for (let index=0;index<sequence.length;index++) {
      const next=weight(sequence[index])
      const total=sizes[index]
      if (index>0&&next>=target&&!isVerses&&total+next>upper) break
      if (index>0&&total+next>upper&&total>=target*(1-tolerance)) break
      sizes.push(total+next)
      if (total+next>upper) break
    }
    if (isVerses&&!lookahead) return sequence.slice(0,Math.min(sequence.length,Math.max(1,Math.round(target))))
    const terminal=sizes.length-1
    const cost=(count:number)=>{
      const size=sizes[count]
      const last=this.layout.ayahs[sequence[count-1]]
      const next=this.layout.ayahs[sequence[count]]
      const abs=Math.abs(size-target)/target
      const chapterBoundary=!next||next.surah!==last.surah
      const continuesShort=next?.surah===last.surah&&this.layout.chapterLines[last.surah-1]<=15
      const oneSmallTail=next?.surah===last.surah&&next.verse>=next.surahVerses-1
        &&this.layout.amount([{surah:next.surah,from:next.verse,to:next.surahVerses}])<3.75
      const outside=size<target*(1-tolerance)-epsilon||size>upper+epsilon
      return abs+(outside?0.35:0)+(oneSmallTail?0.42:0)+(plan.shortSurahs&&continuesShort?0.30:0)
        -(chapterBoundary&&count>1?0.06:0)
    }
    let best=1,bestScore=Infinity
    const candidates=Array.from({length:terminal},(_,index)=>index+1)
      .sort((a,b)=>cost(a)-cost(b)||b-a).slice(0,8)
    for (const count of candidates) {
      let score=cost(count)
      if (lookahead&&sequence[count]!==undefined&&remaining===undefined) {
        let rest=sequence.slice(count)
        for (let session=0;session<2&&rest.length;session++) {
          const next=this.choose(rest,amount,plan,undefined,false)
          if (!next.length) break
          const size=this.measure(next,amount)
          const tail=rest.length===next.length
          if (tail&&size<target*(1-tolerance)) score+=(1-size/target)*0.28
          rest=rest.slice(next.length)
        }
      }
      if (score<bestScore-epsilon||Math.abs(score-bestScore)<epsilon&&count>best) {
        best=count
        bestScore=score
      }
    }
    return sequence.slice(0,best)
  }

  portion(sequence:number[],amount:QuranAmount,plan:Pick<QuranPlan,'flexibility'|'shortSurahs'>,
    reason:SuggestionReason, remaining?:number):QuranPortion {
    const chosen=this.choose(sequence,amount,plan,remaining)
    if (!chosen.length) return this.describe([])
    const result=this.describe(chosen,[reason])
    const last=this.layout.ayahs[chosen.at(-1)!]
    const next=this.layout.ayahs[sequence[chosen.length]]
    if (chosen.length===1&&amount.unit!=='verses'&&amount.unit!=='surah'&&result.lines>=this.target(amount)-epsilon) result.reasons.push('long-ayah')
    if (chosen.length>1&&plan.shortSurahs&&last.endsSurah&&this.layout.chapterLines[last.surah-1]<=15) result.reasons.push('short-surah')
    if (last.endsSurah&&chosen.length>2&&next?.surah!==last.surah&&reason!=='review-due'&&amount.unit!=='surah') {
      const prior=this.layout.ayahs[chosen[chosen.length-2]]
      const target=remaining??this.target(amount)
      const previousAmount=this.measure(chosen.slice(0,-1),amount)
      if (prior.surah===last.surah&&previousAmount>=target*(1-plan.flexibility/100)&&previousAmount<=target) result.reasons.push('avoid-tail')
    }
    return result
  }
}

export const quranSegments = new QuranSegmentEngine()
