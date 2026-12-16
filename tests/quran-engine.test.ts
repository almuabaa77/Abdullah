import assert from 'node:assert/strict'
import test from 'node:test'
import { api, type Repository } from '../server/api'
import { createState } from '../server/seed'
import { dateKey, dayOffset, emptyDaily, validateSegments, type Circle, type Daily, type Segment } from '../src/domain'
import { QuranLayoutService, quranLayout } from '../src/quran/layout'
import madaniCoordinates from '../src/quran/madani-layout.json'
import { defaultQuranPlan, resolvedPlan, validatePlan, type QuranAmount } from '../src/quran/plan'
import { quranSegments } from '../src/quran/segment-engine'
import { NextSessionPlanner, QuranSuggestionService } from '../src/quran/suggestion'
import { prepareRecitation } from '../src/recitation-draft'

const date='2026-12-13', studentId='test-student'
const passage=(surah:number,from:number,to=from):Segment=>({surah,from,to})
const record=(day:string,memorization:Segment[],extra:Partial<Daily>={}):Daily=>({
  ...emptyDaily(studentId,day),memorization,memorizationStatus:memorization.length?'complete':'none',...extra
})
const circle:Circle={id:'circle',name:'Test',teacherId:'demo-teacher',days:[0,1,3],holidays:['2026-12-14']}
const create=(records:Daily[]=[],studentPlan?:Parameters<typeof resolvedPlan>[2],established?:boolean)=>
  new QuranSuggestionService({records,studentId,date,circle,studentPlan,established})

test('pinned layout covers 604 pages with fractional shared lines and cross-page ayahs',()=>{
  assert.equal(quranLayout.available,true)
  assert.equal(quranLayout.edition,'madani-hafs-qpc-v1-1405h')
  assert.equal(quranLayout.ayahs.length,6236)
  assert.equal(quranLayout.pageAyahs.size,604)
  const sums=new Map<string,number>()
  let shared=0
  const seen=new Set<string>()
  for(const ayah of quranLayout.ayahs) {
    assert.ok(ayah.juz>=1&&ayah.juz<=30&&ayah.hizb>=1&&ayah.hizb<=60)
    assert.ok(ayah.lines.length>0&&ayah.amount>0)
    for(const line of ayah.lines) {
      const key=line.page+'/'+line.line
      if(seen.has(key))shared++
      seen.add(key)
      sums.set(key,(sums.get(key)??0)+line.fraction)
    }
  }
  assert.ok(shared>0)
  assert.ok([...sums.values()].every(sum=>Math.abs(sum-1)<0.00001))
  assert.ok(quranLayout.pageLines.get(1)!<15)
})

test('a verse that crosses a page is measured on both pages and is never split',()=>{
  const data=structuredClone(madaniCoordinates)
  const lineCounts=data.lines as Record<string,number>
  const index=Array.from({length:601},(_,i)=>i+2).map(page=>quranLayout.pageAyahs.get(page)!.at(-1)!)
    .find(index=>data.verses[index].at(-1)!>=2)!
  const parts=data.verses[index], nextPageLine=data.verses[index+1][0]
  const oldLine=parts.at(-3)!
  parts[parts.length-2]--
  parts[parts.length-1]--
  parts.push(nextPageLine,1,1)
  lineCounts[oldLine]--
  lineCounts[nextPageLine]++
  const layout=new QuranLayoutService(data)
  assert.equal(layout.available,true)
  const ayah=layout.ayahs[index]
  assert.notEqual(ayah.lines[0].page,ayah.lines.at(-1)?.page)
  for(const slice of ayah.lines)assert.ok(slice.fromToken<=slice.toToken)
  assert.equal(ayah.amount,ayah.lines.reduce((sum,line)=>sum+line.fraction,0))
  assert.deepEqual(layout.ranges([index]),[passage(ayah.surah,ayah.verse)])
})

test('An-Nas and Al-Falaq stay whole when collecting short surahs',()=>{
  const sequence=quranSegments.route('descending')
  const result=quranSegments.portion(sequence,{unit:'halfPage'},defaultQuranPlan,'continue')
  assert.deepEqual(result.segments.slice(0,2),[passage(114,1,6),passage(113,1,5)])
  assert.ok(result.reasons.includes('short-surah'))
  for(const segment of result.segments)assert.equal(segment.to,quranLayout.chapters[segment.surah-1].count)
})

test('Al-Ala lookahead closes the chapter cleanly without a one-ayah tail',()=>{
  let remaining=[...quranLayout.indices([passage(87,1,19)])]
  const parts:number[][]=[]
  while(remaining.length){
    const chosen=quranSegments.choose(remaining,{unit:'halfPage'},defaultQuranPlan)
    parts.push(chosen)
    remaining=remaining.slice(chosen.length)
  }
  assert.equal(parts.flat().length,19)
  assert.ok(parts.at(-1)!.length>1)
  assert.deepEqual(parts.flat(),[...quranLayout.indices([passage(87,1,19)])])
})

test('long ayahs, a full page from its boundary, and lawful manual amounts',()=>{
  const initial=quranLayout.index({surah:2,verse:282})!
  const result=quranSegments.portion([initial,initial+1],{unit:'halfPage'},defaultQuranPlan,'continue')
  assert.deepEqual(result.segments,[passage(2,282)])
  assert.ok(result.reasons.includes('long-ayah'))
  const preceding=quranSegments.choose([initial-1,initial,initial+1],{unit:'halfPage'},defaultQuranPlan)
  assert.deepEqual(preceding,[initial-1])
  const page=quranLayout.pageAyahs.get(40)!
  const full=quranSegments.choose([...page,page.at(-1)!+1],{unit:'fullPage'},defaultQuranPlan)
  assert.deepEqual(full,page)
  const firstPage=quranLayout.pageAyahs.get(1)!
  const half=quranSegments.choose([...firstPage,firstPage.at(-1)!+1],{unit:'halfPage'},defaultQuranPlan)
  assert.ok(half.length<firstPage.length)
  assert.ok(Math.abs(quranSegments.measure(half,{unit:'halfPage'})-quranLayout.pageLines.get(1)!/2)<1.5)
  assert.throws(()=>validatePlan({review:{unit:'verses',value:0}}))
  assert.throws(()=>validatePlan({start:{surah:114,verse:7}},true))
})

test('full Quran simulation preserves every verse across directions and quantities',()=>{
  const amounts:QuranAmount[]=[{unit:'quarterPage'},{unit:'halfPage'},{unit:'threeQuarterPage'},{unit:'fullPage'},
    {unit:'twoPages'},{unit:'lines',value:6.5},{unit:'verses',value:13},{unit:'surah'},{unit:'custom',value:9.5}]
  for(const direction of ['ascending','descending'] as const) {
    const route=quranSegments.route(direction)
    for(const amount of amounts) {
      const combined:number[]=[]
      for(let cursor=0;cursor<route.length;){
        const result=quranSegments.choose(route.slice(cursor),amount,defaultQuranPlan)
        assert.ok(result.length)
        const segments=validateSegments(quranLayout.ranges(result))
        assert.deepEqual([...quranLayout.indices(segments)],result)
        combined.push(...result)
        cursor+=result.length
      }
      assert.equal(new Set(combined).size,6236)
      assert.deepEqual(combined,route)
    }
  }
})

test('coverage detects skipped surahs, retains deferred gaps, and ignores ordering of completed recitations',()=>{
  const gaps=[record('2026-12-09',[passage(112,1,4)]),record('2026-12-10',[passage(114,1,6)])]
  const service=create(gaps)
  assert.deepEqual(service.detectMissingSegments(studentId),[passage(113,1,5)])
  assert.deepEqual(service.generateSuggestion('memorization').segments,[passage(113,1,5)])
  assert.equal(service.generateSuggestion('memorization',{ignoreMissing:true}).segments[0].surah,111)
  const scheduled=create([...gaps,record('2026-12-12',[],{nextDate:date,nextMemorization:[passage(111,1,5)]})])
  assert.deepEqual(scheduled.generateSuggestion('memorization',{preferCurrentSchedule:true}).segments,[passage(113,1,5)])
  assert.deepEqual(scheduled.generateSuggestion('memorization',{preferCurrentSchedule:true,ignoreMissing:true}).segments,[passage(111,1,5)])
  const deferred=create(gaps,{deferred:[{segments:[passage(113,1,5)],until:'2026-12-14'}]})
  assert.deepEqual(deferred.detectMissingSegments(studentId),[])
  assert.equal(deferred.progress.at(quranLayout.index({surah:113,verse:1})!).status,'DEFERRED')
  assert.deepEqual(create(gaps,{deferred:[{segments:[passage(113,1,5)],until:date}]}).detectMissingSegments(studentId),[passage(113,1,5)])
  const filled=create([...gaps,record('2026-12-12',[passage(113,1,5)])])
  assert.deepEqual(filled.detectMissingSegments(studentId),[])
  assert.equal(filled.generateSuggestion('memorization').segments[0].surah,111)
})

test('detects skipped verses within a surah and schedules the remainder after an actual partial result',()=>{
  const disjoint=create([record('2026-12-10',[passage(87,1,5),passage(87,8,12)])])
  assert.deepEqual(disjoint.detectMissingSegments(studentId),[passage(87,6,7)])
  assert.deepEqual(disjoint.generateSuggestion('memorization').segments,[passage(87,6,7)])
  const previous=record('2026-12-09',[],{nextDate:date,nextMemorization:[passage(87,1,12)]})
  const actual=record(date,[passage(87,1,8)],{memorizationStatus:'partial'})
  const planner=new NextSessionPlanner({records:[previous],studentId,date,circle,studentPlan:{start:{surah:87,verse:1}}})
  const next=planner.preview(actual)
  assert.equal(next.nextDate,'2026-12-16')
  assert.equal(next.memorization.segments[0].from,9)
  assert.deepEqual(planner.nextDates(date,2),['2026-12-16','2026-12-20'])
})

test('absence, schedule-only, drafts, historical gaps, and brand-new students are separate',()=>{
  const absent=record('2026-12-12',[],{attendance:'absent',nextDate:date,nextMemorization:[passage(114,1,6)]})
  const established=create([absent],undefined,true)
  assert.equal(established.progress.entries.size,0)
  assert.equal(established.generateSuggestion('memorization').manualReason,'start-unknown')
  assert.deepEqual(established.generateSuggestion('memorization',{preferCurrentSchedule:true}).segments,[passage(114,1,6)])
  assert.equal(create([],undefined,true).generateSuggestion('memorization').manualReason,'start-unknown')
  assert.equal(create().generateSuggestion('memorization').segments[0].surah,114)
  assert.equal(create([absent],undefined,false).generateSuggestion('memorization').segments[0].surah,114)
  const outOfOrder=create([record('2026-12-12',[passage(112,1,4)])],undefined,false)
  assert.deepEqual(outOfOrder.detectMissingSegments(studentId),[passage(114,1,6),passage(113,1,5)])
  assert.deepEqual(create().generateSuggestion('memorization',{manual:true,start:{surah:114,verse:7}}).segments,[])
  const historical=create([record('2026-11-01',[passage(87,11,13)],{historicalImport:true})])
  assert.equal(historical.progress.at(quranLayout.index({surah:87,verse:11})!).source,'import')
  assert.equal(historical.generateSuggestion('memorization').segments[0].from,14)
  assert.deepEqual(historical.detectMissingSegments(studentId),[])
  const draft=prepareRecitation([absent],studentId,date,circle,'recite')
  assert.deepEqual(draft.suggested,['memorization'])
  assert.equal(draft.base.memorization.length,0)
  assert.equal(draft.draft.memorizationStatus,'none')
})

test('revision uses demonstrated memorization, includes all short coverage, and orders weak material first',()=>{
  const raw=[record('2026-12-09',[passage(114,1,6)]),record('2026-12-11',[],{
    review:[passage(114,1,2),passage(113,1,2)],reviewStatus:'partial'
  })]
  const service=create(raw)
  assert.deepEqual(service.generateSuggestion('review').segments,[passage(114,1,6)])
  assert.equal(service.progress.at(quranLayout.index({surah:114,verse:1})!).reviewCount,1)
  assert.equal(service.progress.at(quranLayout.index({surah:113,verse:1})!).memorized,false)
  assert.deepEqual(service.generateSuggestion('review',{amount:{unit:'verses',value:1}}).segments,[passage(114,1)])
  const prior=create([],{prior:[passage(112,1,4)]},true)
  assert.deepEqual(prior.generateSuggestion('review').segments,[passage(112,1,4)])
  const replay=create([...raw,raw[1]])
  assert.equal(replay.progress.at(quranLayout.index({surah:114,verse:1})!).reviewCount,1)
})

test('manual additions use the outstanding quantity and do not overlap previous rows',()=>{
  const service=create([], {start:{surah:87,verse:1}})
  const reference=service.generateSuggestion('memorization',{amount:{unit:'verses',value:10},manual:true,
    existing:[passage(87,1,4)],start:{surah:87,verse:5}})
  assert.deepEqual(reference.segments,[passage(87,5,10)])
  const above=service.generateSuggestion('memorization',{amount:{unit:'verses',value:2},manual:true,
    existing:[passage(87,1,4)],extra:true})
  assert.equal(above.overPlan,true)
  assert.deepEqual(above.segments,[passage(87,5,6)])
  const inherited=resolvedPlan({flexibility:30,review:{unit:'quarterPage'}},{flexibility:10},{memorization:{unit:'twoPages'}})
  assert.equal(inherited.flexibility,10)
  assert.equal(inherited.review.unit,'quarterPage')
  assert.equal(inherited.memorization.unit,'twoPages')
  const malformed=new QuranLayoutService({edition:'unknown',pages:0,ayahs:0,lines:{},verses:[],juzStarts:[],hizbStarts:[],tanzilMetadataSha256:'',coordinatesSha256:''} as never)
  assert.equal(malformed.available,false)
})

test('highly fragmented historical memorization can still report every gap',()=>{
  const known=Array.from({length:143},(_,i)=>passage(2,2*i+2))
  const service=create([record('2026-12-10',known)],{start:{surah:2,verse:1}})
  assert.equal(service.detectMissingSegments(studentId).length,143)
  assert.throws(()=>validateSegments([...known,known[0]]),/تتداخل/)
})

test('settings and deferrals are authorized, archived and live records stay intact, and retries do not duplicate points',async()=>{
  const principal={id:'root-admin',name:'Administrator',role:'admin' as const,status:'active' as const}
  const state=createState(principal,true)
  const learner=state.students[0]
  const today=dateKey()
  state.circles[0].days=[0,1,2,3,4,5,6]
  const history=[record(dayOffset(today,-3),[passage(114,1,6)]),record(dayOffset(today,-2),[passage(112,1,4)],{historicalImport:true})]
    .map(item=>({...item,studentId:learner.id}))
  state.daily=history
  let stored=structuredClone(state),revision=1
  const repo:Repository={
    read:async()=>({revision,data:JSON.stringify(stored)}),
    create:async()=>{},
    write:async(_id,expected,next)=>{if(expected!==revision)return false;stored=structuredClone(next);revision++;return true}
  }
  const post=(role:string,body:Record<string,unknown>,op=crypto.randomUUID())=>api(new Request('https://test.invalid/api/workspace',{
    method:'POST',headers:{'content-type':'application/json','oai-authenticated-user-id':principal.id,'x-preview-role':role},
    body:JSON.stringify({...body,op})
  }),repo)
  assert.equal((await post('teacher',{action:'quran-plan',scope:'school',plan:{flexibility:15}})).status,403)
  assert.equal((await post('parent',{action:'quran-plan',scope:'student',studentId:learner.id,plan:{flexibility:15}})).status,403)
  assert.equal((await post('admin',{action:'quran-plan',scope:'circle',circleId:learner.circleId,plan:{flexibility:15}})).status,200)
  assert.equal((await post('teacher',{action:'quran-defer',studentId:learner.id,segments:[passage(113,1,5)],until:dayOffset(today,7)})).status,200)
  assert.equal((await post('teacher',{action:'quran-plan',scope:'student',studentId:learner.id,plan:{review:{unit:'lines',value:5}}})).status,200)
  assert.equal(stored.students[0].quranPlan?.deferred?.length,1)
  assert.deepEqual(stored.daily,history)
  const op=crypto.randomUUID()
  const body={action:'daily',studentId:learner.id,date:today,memorization:[passage(111,1,2)],memorizationStatus:'complete',
    nextDate:dayOffset(today,1),nextMemorization:[passage(111,3,5)],attendance:'absent'}
  assert.equal((await post('teacher',body,op)).status,200)
  const points=stored.daily.at(-1)?.points
  const savedRevision=revision
  assert.equal((await post('teacher',body,op)).status,200)
  assert.equal(revision,savedRevision)
  assert.equal(stored.daily.at(-1)?.points,points)
  assert.equal(stored.daily.at(-1)?.attendance,'present')
  assert.deepEqual(stored.daily.slice(0,-1),history)
})
