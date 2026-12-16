import { useMemo, useRef, useState } from 'react'
import { BookOpen, CalendarDays, Check, CircleCheck, ListChecks, Plus, Sparkles, Trash2, UserCheck } from 'lucide-react'
import { circleMeets, dayOffset, expandRange, idFor, isRecitationDue, pointsFor, resolveAttendance, sameSegments, segmentLabel, surahs, validateSegments, type Attendance, type Daily, type ReminderField, type Result, type Segment, type Student } from './domain'
import { Avatar, Modal, dateLabel, nameFor, statusText, useWorkspace, type WizardMode } from './ui'
import { RecitationBadge, StudentPicker } from './recitation-roster'
import { outcome, prepareRecitation, recitationKinds, type RecitationKind } from './recitation-draft'
import { NextSessionPlanner, QuranSuggestionService, type QuranSuggestion } from './quran/suggestion'
import { quranLayout, type VerseAddress } from './quran/layout'
import type { QuranAmount } from './quran/plan'
import { QuranAmountField, QuranSuggestionCard, QuranPlanForm } from './quran-controls'

type SegmentProposal=(existing:Segment[],start?:VerseAddress,extra?:boolean)=>QuranSuggestion

function mergeAdjacent(segments:Segment[]) {
  const compact:Segment[]=[]
  for (const segment of validateSegments(segments)) {
    const tail=compact.at(-1)
    if(tail?.surah===segment.surah&&tail.to+1===segment.from)tail.to=segment.to
    else compact.push({...segment})
  }
  return compact
}

function Segments({ value, change, label, propose }: {value:Segment[];change:(next:Segment[])=>void;label:string;propose:SegmentProposal}) {
  const {en,t} = useWorkspace()
  const [range,setRange] = useState(false)
  const [start,setStart] = useState({surah:value.at(-1)?.surah??114,from:0,to:0})
  const [end,setEnd] = useState({surah:value.at(-1)?.surah??114,from:0,to:0})
  const [descending,setDescending] = useState(false)
  const [error,setError] = useState('')
  const [extra,setExtra] = useState(false)
  const pick = (selected:number, set:(surah:number)=>void, label:string) => <select aria-label={label} value={selected} onChange={e=>set(Number(e.target.value))}>{surahs.map(s=><option key={s.id} value={s.id}>{en?s.en:s.name}</option>)}</select>
  const edit = (index:number, segment:Segment) => {change(value.map((s,i)=>i===index?segment:s));setError('')}
  const count=[...new Set(quranLayout.indices(value))].length
  const addSegment = () => {
    try {
      const answer=propose(validateSegments(value),undefined,true)
      if(!answer.segments.length) {
        setRange(true)
        setError(answer.manualReason==='layout-unavailable'?t('بيانات تخطيط المصحف غير متاحة. أدخل المقطع يدويًا.','The Mushaf layout is unavailable. Enter the passage manually.'):
          t('يمكنك تحديد نطاق يدوي عند الحاجة.','You can enter a range manually if needed.'))
        return
      }
      change(mergeAdjacent([...value,...answer.segments]))
      setExtra(Boolean(answer.overPlan))
      setError('')
    } catch(e) {setError((e as Error).message)}
  }
  function editStart(index:number,surah:number,from:number,to=0) {
    const proposal=from>0?propose(value.filter((_,j)=>j!==index),{surah,verse:from},true)
      .segments.find(segment=>segment.surah===surah&&segment.from===from):undefined
    edit(index,{surah,from,to:proposal?.to??(to>=from?to:0)})
  }
  return <div className="segment-group">
    <div className="segment-title"><strong><BookOpen size={16}/>{label}</strong><span className="count-pill">{count} {t('آية','verses')}</span></div>
    {!value.length&&!range&&<div className="segment-empty">{t('أضف مقطعًا أو حدّد نطاقًا من الآيات.','Add a passage or choose a verse range.')}</div>}
    {value.map((s,i)=><div className="segment-row" key={i}>
      <label>{t('السورة','Surah')}{pick(s.surah, n=>{
        const part=propose(value.filter((_,j)=>j!==i),{surah:n,verse:1},true).segments.find(segment=>segment.surah===n)
        edit(i,part??{surah:n,from:0,to:0})
      },t('السورة','Surah'))}</label>
      <label>{t('من آية','From verse')}<input type="number" inputMode="numeric" min="1" max={surahs[s.surah-1].count} value={s.from||''} onChange={e=>editStart(i,s.surah,Number(e.target.value),s.to)}/></label>
      <label>{t('إلى آية','To verse')}<input type="number" inputMode="numeric" min={s.from||1} max={surahs[s.surah-1].count} value={s.to||''} onChange={e=>edit(i,{...s,to:Number(e.target.value)})}/></label>
      <button className="icon-button danger" type="button" aria-label={t('حذف مقطع','Remove segment')} onClick={()=>change(value.filter((_,j)=>j!==i))}><Trash2 size={16}/></button>
    </div>)}
    {extra&&value.length>0&&<small>{t('أُضيف مقطع زيادة على الخطة.','An extra passage was added beyond the plan.')}</small>}
    <div className="chip-row"><button className="btn btn-outline compact" type="button" onClick={addSegment}><Plus size={15}/>{t('إضافة مقطع','Add segment')}</button><button type="button" className="btn btn-subtle compact" onClick={()=>{setRange(!range);setError('')}}>{t('إدخال نطاق يدوي','Enter a range manually')}</button></div>
    {range&&<div className="range-form">
      <div className="field-pair"><label>{t('سورة البداية','Start surah')}{pick(start.surah,n=>setStart({...start,surah:n}),t('سورة البداية','Start surah'))}</label><label>{t('آية البداية','Start verse')}<input type="number" min={1} value={start.from||''} onChange={e=>setStart({...start,from:Number(e.target.value)})}/></label></div>
      <div className="field-pair"><label>{t('سورة النهاية','End surah')}{pick(end.surah,n=>setEnd({...end,surah:n}),t('سورة النهاية','End surah'))}</label><label>{t('آية النهاية','End verse')}<input type="number" min={1} value={end.to||''} onChange={e=>setEnd({...end,to:Number(e.target.value)})}/></label></div>
      <label className="check-line"><input type="checkbox" checked={descending} onChange={e=>setDescending(e.target.checked)}/>{t('ترتيب السور تنازليًا','Descending surah order')}</label>
      <button className="btn btn-primary compact" type="button" onClick={()=>{ try { change(mergeAdjacent([...value,...expandRange(start,end,descending)]));setRange(false);setError('') } catch(e) {setError((e as Error).message)} }}><Plus size={15}/>{t('إضافة النطاق','Add range')}</button>
    </div>}
    {error&&<p className="error-text" role="alert">{error}</p>}
  </div>
}

function PartialVerse({segments,onConfirm}:{segments:Segment[];onConfirm:(segments:Segment[])=>void}) {
  const {en,t}=useWorkspace()
  const [selected,setSelected]=useState(0)
  const [last,setLast]=useState(0)
  const [error,setError]=useState('')
  const index=Math.min(selected,segments.length-1)
  const segment=segments[index]
  if(!segment)return null
  return <div className="field-pair">
    {segments.length>1&&<label>{t('المقطع الذي وصل إليه','Last passage reached')}<select value={index} onChange={event=>{setSelected(Number(event.target.value));setLast(0)}}>
      {segments.map((part,i)=><option key={i} value={i}>{segmentLabel([part],en)}</option>)}
    </select></label>}
    <label>{t('إلى أي آية وصل الطالب؟','Which verse did the student reach?')}<input type="number" inputMode="numeric" value={last||''} min={segment.from} max={segment.to} onChange={event=>setLast(Number(event.target.value))}/></label>
    <button className="btn btn-outline compact align-end" type="button" onClick={()=>{
      try{
        if(last<segment.from||last>segment.to)throw new Error('Invalid endpoint')
        onConfirm(validateSegments([...segments.slice(0,index),{...segment,to:last}]))
      }
      catch{setError(t('حدّد آية ضمن المقطع.','Use a verse within the passage.'))}
    }}>{t('تطبيق','Apply')}</button>
    <button className="text-button" type="button" onClick={()=>{
      try{onConfirm(validateSegments(segments))}
      catch(e){setError((e as Error).message)}
    }}>{t('اعتماد المقاطع المحددة يدويًا','Confirm manually selected passages')}</button>
    {error&&<p className="error-text" role="alert">{error}</p>}
  </div>
}

const stages = [[BookOpen,'الحفظ الجديد','Memorization'],[ListChecks,'المراجعة','Revision'],[CalendarDays,'الجدولة القادمة','Assignment'],[CircleCheck,'النقاط والاعتماد','Points & submit']] as const
const attendance = ['present','pending','absent','leave','excused'] as const
export function EntryWizard({ student, mode, preset, circleId, focus, close }: {student?:Student; mode:WizardMode; preset?:Partial<Daily>; circleId?:string; focus?:ReminderField; close:()=>void}) {
  const {data,t,en,post,tell} = useWorkspace()
  const [selected,setStudent] = useState(student)
  const focusedRecitation = focus==='memorization'||focus==='review' ? focus : undefined
  const initialStep = (focus ?? mode)==='review'?1:0
  const [step,setStep] = useState(initialStep)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [dirty,setDirty] = useState(false)
  const [editing,setEditing] = useState(mode==='edit')
  const body = useRef<HTMLDivElement>(null)
  const isRecite = mode==='recite'||mode==='review'||mode==='edit'
  const [op,setOp] = useState(idFor)
  const date = preset?.date || data.date
  const init = (s:Student, records=data.daily, values=preset) => prepareRecitation(records,s.id,date,data.circles.find(c=>c.id===s.circleId),mode,values,s,data.quranPlan)
  const [entry,setEntry] = useState(()=>student?init(student):undefined)
  const [attendanceEdited,setAttendanceEdited] = useState(preset?.attendance !== undefined)
  const [dayAmount,setDayAmount]=useState<Partial<Record<RecitationKind,QuranAmount>>>({})
  const [nextTouched,setNextTouched]=useState<Partial<Record<'nextMemorization'|'nextReview'|'nextDate',boolean>>>({
    nextMemorization:preset?.nextMemorization!==undefined,nextReview:preset?.nextReview!==undefined,nextDate:preset?.nextDate!==undefined
  })
  const [ignoreMissing,setIgnoreMissing]=useState(false)
  const [requestedSchedule,setRequestedSchedule]=useState(false)
  const [restoreSchedule,setRestoreSchedule]=useState(false)
  const [planOpen,setPlanOpen]=useState(false)
  const [partial,setPartial]=useState<RecitationKind>()
  const [defer,setDefer]=useState('')
  const [deferBusy,setDeferBusy]=useState(false)
  const currentStudent=data.students.find(s=>s.id===selected?.id)??selected
  const circle=data.circles.find(c=>c.id===currentStudent?.circleId)
  const planning=useMemo(()=>currentStudent?{
    studentId:currentStudent.id,date,records:data.daily,circle,schoolPlan:data.quranPlan,
    studentPlan:currentStudent.quranPlan,established:currentStudent.quranNewStudent!==true
  }:undefined,[currentStudent,date,data.daily,circle,data.quranPlan])
  const dailyEngine=useMemo(()=>planning?new QuranSuggestionService(planning):undefined,[planning])
  const nextPlanner=useMemo(()=>planning?new NextSessionPlanner(planning):undefined,[planning])
  const title = focusedRecitation==='memorization' ? t('الحفظ الجديد','New memorization') : focusedRecitation==='review' ? t('المراجعة','Revision')
    : editing ? t('تعديل سجل الطالب','Edit student record') : ({recite:t('تسجيل تسميع','Record recitation'),review:t('تسجيل مراجعة','Log revision'),attendance:t('تسجيل الحضور','Record attendance'),schedule:t('الجدولة القادمة','Upcoming assignment'),points:t('تعديل النقاط','Adjust points'),edit:t('تعديل سجل الطالب','Edit student record')})[mode]
  const select = (s:Student, next=init(s)) => {
    setStudent(s);setEntry(next);setStep(initialStep);setError('');setDirty(false)
    setAttendanceEdited(next.draft.attendance!==next.base.attendance);setEditing(mode==='edit');setOp(idFor())
    setPartial(undefined);setDayAmount({});setIgnoreMissing(false);setRequestedSchedule(false);setRestoreSchedule(false);setDefer('')
    setNextTouched({nextMemorization:preset?.nextMemorization!==undefined,nextReview:preset?.nextReview!==undefined,nextDate:preset?.nextDate!==undefined})
  }
  const exit = () => {if(!busy&&(!dirty||window.confirm(t('مغادرة التسجيل قبل حفظ التغييرات؟','Leave this entry without saving changes?'))))close()}
  if (!selected || !entry) return <Modal title={title} close={exit} appearance="entry-dialog entry-picker-dialog">
    <div className="modal-body"><div className="entry-picker-title"><span className="stat-icon tint-green"><BookOpen size={21}/></span><div><h3>{t('اختر الطالب','Select a student')}</h3><p>{dateLabel(date,en,true)}</p></div></div>
    <StudentPicker date={date} students={circleId?data.students.filter(item=>item.circleId===circleId):undefined} defaultFilter={mode==='recite'?'due':'all'} select={select}/></div>
  </Modal>
  const {base,draft:manualDraft,suggested,suggestions} = entry
  const confirmed = {...manualDraft}
  for (const kind of suggested) {
    confirmed[kind] = base[kind]
    confirmed[outcome[kind]] = base[outcome[kind]]
  }
  if(partial) {
    confirmed[partial]=base[partial]
    confirmed[outcome[partial]]=base[outcome[partial]]
  }
  const existing = data.daily.find(d=>d.studentId===selected.id&&d.date===date)
  const changedElsewhere = (existing?.version ?? 0)!==(base.version ?? 0)
  const scheduledDate=manualDraft.nextDate>date&&circleMeets(manualDraft.nextDate,circle)?manualDraft.nextDate:undefined
  const preview=(mode==='schedule'||isRecite)&&(!editing||date===data.date||requestedSchedule)&&!partial
    ? nextPlanner?.preview(confirmed,{date:scheduledDate,ignoreMissing,manual:requestedSchedule}) : undefined
  const draft={...manualDraft}
  for(const [field,kind] of [['nextMemorization','memorization'],['nextReview','review']] as const) {
    if(!nextTouched[field]&&!draft[field].length&&(restoreSchedule||!base.clearedAssignment?.includes(field))&&preview?.[kind].segments.length) {
      draft[field]=preview[kind].segments
    }
  }
  if(!nextTouched.nextDate&&!scheduledDate&&(draft.nextMemorization.length||draft.nextReview.length))draft.nextDate=preview?.nextDate??draft.nextDate
  const update = (part:Partial<Daily>) => {
    if(part.nextDate!==undefined||part.nextMemorization!==undefined||part.nextReview!==undefined)setNextTouched(current=>({
      ...current,...(part.nextDate!==undefined?{nextDate:true}:{}),
      ...(part.nextMemorization!==undefined?{nextMemorization:true}:{}),...(part.nextReview!==undefined?{nextReview:true}:{})
    }))
    setEntry({...entry,draft:{...manualDraft,...part}})
    setError('');setDirty(true);setOp(idFor())
  }
  const propose=(kind:RecitationKind,future=false):SegmentProposal=>(value,start,extra)=>{
    const planned=future&&planning?new QuranSuggestionService({...planning,date:draft.nextDate||date,draft:confirmed}):dailyEngine
    return planned?.generateSuggestion(kind,{
      manual:true,amount:future?undefined:dayAmount[kind],existing:value,start,extra,ignoreMissing
    })??{segments:[],lines:0,verses:0,missing:[],reasons:[]}
  }
  const replaceSuggestion=(kind:RecitationKind,settings:{amount?:QuranAmount;ignoreMissing?:boolean;preferCurrentSchedule?:boolean}={})=>{
    const next=dailyEngine?.generateSuggestion(kind,{...settings,manual:true})
    if(!next)return
    setEntry({...entry,draft:{...manualDraft,[kind]:next.segments,[outcome[kind]]:'none'},suggestions:{...suggestions,[kind]:next},
      suggested:[...suggested.filter(item=>item!==kind),...(next.segments.length?[kind]:[])]})
    setPartial(undefined);setDirty(true);setError('');setOp(idFor())
  }
  const setActual=(kind:RecitationKind,segments:Segment[],status:Result)=>{
    setEntry({...entry,suggested:suggested.filter(item=>item!==kind),
      draft:{...manualDraft,[kind]:segments,[outcome[kind]]:segments.length?status:'none'}})
    setPartial(undefined);setDirty(true);setError('');setOp(idFor())
  }
  async function deferGap(segments:Segment[]) {
    setDeferBusy(true);setError('')
    try {
      await post('quran-defer',{studentId:selected!.id,segments,until:defer})
      setDefer('')
      setIgnoreMissing(true)
      replaceSuggestion('memorization',{ignoreMissing:true,amount:dayAmount.memorization})
    } catch(e) {setError((e as Error).message)} finally {setDeferBusy(false)}
  }
  const changedRecitation = recitationKinds.filter(kind=>(!focusedRecitation||kind===focusedRecitation)
    &&(!sameSegments(base[kind],confirmed[kind])||base[outcome[kind]]!==confirmed[outcome[kind]]))
  const closed=data.closed.includes(selected.circleId+'/'+date)
  const explicitAttendance=attendanceEdited?draft.attendance:undefined
  const recordedAttendance=resolveAttendance(base,confirmed,explicitAttendance,closed,mode==='attendance').attendance
  const computed = pointsFor({...confirmed,memorizationStatus:confirmed.memorization.length?confirmed.memorizationStatus:'none',reviewStatus:confirmed.review.length?confirmed.reviewStatus:'none',attendance:recordedAttendance},data.rules)
  const nextStudent = mode==='recite'&&!editing&&data.students.find(s=>s.active&&s.id!==selected.id&&s.circleId===selected.circleId&&isRecitationDue(data.daily.find(d=>d.studentId===s.id&&d.date===date)))
  const assignmentChanged = draft.nextDate!==base.nextDate || !sameSegments(draft.nextMemorization,base.nextMemorization) || !sameSegments(draft.nextReview,base.nextReview)
  const validateSchedule = () => {
    const nextMemorization=validateSegments(draft.nextMemorization),nextReview=validateSegments(draft.nextReview)
    if ((nextMemorization.length||nextReview.length)&&(!draft.nextDate||draft.nextDate<=date||!circleMeets(draft.nextDate,circle))) throw new Error(t('اختر تاريخًا قادمًا يوافق أحد أيام الحلقة.','Choose a future date on a circle day.'))
    return {
      nextDate:draft.nextDate,
      ...(!sameSegments(base.nextMemorization,nextMemorization)?{nextMemorization}:{}),
      ...(!sameSegments(base.nextReview,nextReview)?{nextReview}:{}),
    }
  }
  const save = async (continueNext=false) => {
    setBusy(true);setError('')
    try {
      if(partial)throw new Error(t('حدّد آخر آية سمعها الطالب قبل الحفظ.','Record the last verse reached before saving.'))
      if(focusedRecitation&&(!confirmed[focusedRecitation].length||suggested.includes(focusedRecitation))) {
        throw new Error(t('أضف مقطعًا وأكّد حالة الإنجاز قبل الحفظ.','Add a passage and confirm the outcome before saving.'))
      }
      const values:Record<string,unknown> = {studentId:selected.id,date:draft.date,entry:editing?'edit':'record',baseVersion:base.version ?? 0}
      if (explicitAttendance!==undefined) values.attendance=explicitAttendance
      if (mode==='attendance') values.confirmDefaultAttendance=true
      if (mode==='points'||isRecite) {
        if(draft.bonus!==base.bonus)values.bonus=draft.bonus
        if(draft.note!==base.note)values.note=draft.note
      }
      if (assignmentChanged&&(mode==='schedule'||isRecite&&(changedRecitation.length>0||requestedSchedule||Object.values(nextTouched).some(Boolean)))) {
        Object.assign(values,validateSchedule())
      }
      if (isRecite) {
        for (const kind of changedRecitation) {
          values[kind] = validateSegments(confirmed[kind])
          values[outcome[kind]] = confirmed[outcome[kind]]
        }
      }
      const saved = await post('daily',values,op)
      tell(t(`حُفظ سجل ${nameFor(selected,en)}`,`${nameFor(selected,en)}’s record was saved`))
      if(continueNext){
        const candidate = saved.students.find(s=>s.active&&s.id!==selected.id&&s.circleId===selected.circleId&&isRecitationDue(saved.daily.find(d=>d.studentId===s.id&&d.date===date)))
        if(!candidate){close();return}
        select(candidate,init(candidate,saved.daily,{date}))
        if(body.current)body.current.scrollTop=0
      } else close()
    } catch(e) {setError((e as Error).message)} finally {setBusy(false)}
  }
  const navigate = (index:number) => {setStep(index);setError('');if(body.current)body.current.scrollTop=0}
  const advance = () => {
    try {
      if(partial)throw new Error(t('حدّد آخر آية سمعها الطالب قبل المتابعة.','Record the last verse reached before continuing.'))
      if (step===0) validateSegments(draft.memorization)
      if (step===1) {
        validateSegments(draft.review)
        if(!confirmed.memorization.length&&!confirmed.review.length)throw new Error(t('أكّد حالة الحفظ أو المراجعة قبل المتابعة.','Confirm memorization or revision before continuing.'))
      }
      if (step===2 && assignmentChanged) validateSchedule()
      navigate(step+1)
    } catch(e) {setError((e as Error).message)}
  }
  const acceptAssigned=()=>{
    const next={...manualDraft}
    for(const field of suggested)next[outcome[field]]='complete'
    setEntry({...entry,draft:next,suggested:[]})
    setPartial(undefined);setDirty(true);setOp(idFor())
    navigate(3)
  }
  const resetNext=()=>{
    setNextTouched({})
    setRequestedSchedule(true)
    setRestoreSchedule(true)
    setEntry({...entry,draft:{...manualDraft,nextMemorization:[],nextReview:[],nextDate:''}})
    setDirty(true);setError('');setOp(idFor())
  }
  const pointFields = <div className="field-pair"><label>{t('صافي المكافأة أو الخصم لليوم','Net bonus or deduction for the day')}<input type="number" min={-100} max={100} value={draft.bonus} onChange={e=>update({bonus:Number(e.target.value)})}/></label><label>{t('ملاحظة','Note')}<input value={draft.note} onChange={e=>update({note:e.target.value})} maxLength={400}/></label></div>
  const attendanceField = <label>{t('حالة الحضور','Attendance status')}<select value={explicitAttendance??recordedAttendance} onChange={e=>{setAttendanceEdited(true);update({attendance:e.target.value as Attendance})}}>{attendance.map(s=><option key={s} value={s}>{s==='pending'?t('احتساب تلقائي','Automatic'):statusText(s,t)}</option>)}</select></label>
  const kind:RecitationKind = step===0?'memorization':'review'
  const resultKey = outcome[kind]
  const locked = !editing&&base[kind].length>0
  const currentSuggestion=suggestions[kind]
  const firstGap=dailyEngine?.plan.detectMissing ? dailyEngine.detectMissingSegments(selected.id).slice(0,1) : undefined
  const reason=currentSuggestion?.manualReason
  return <Modal title={title} close={exit} wide appearance="entry-dialog">
    <div className="modal-body" ref={body}>
      <div className="wizard-student entry-student"><Avatar student={selected}/><div><strong>{nameFor(selected,en)}</strong><p>{dateLabel(draft.date,en,true)}</p></div><RecitationBadge record={existing}/></div>
      {changedElsewhere&&<div className="error-box" role="status">{t('حُدّث هذا السجل في جلسة أخرى. حمّل آخر نسخة قبل الحفظ.','This record changed in another session. Load the latest version before saving.')} <button className="text-button" type="button" onClick={()=>{if(!dirty||window.confirm(t('استبدال المسودة بالتغييرات المحفوظة؟','Replace the draft with the saved changes?')))select(selected,init(selected,data.daily,{date}))}}>{t('تحميل آخر نسخة','Load latest version')}</button></div>}
      {isRecite&&!focusedRecitation&&<div className="stepper">{stages.map(([Icon,ar,enLabel],index)=><button type="button" key={ar} className={index===step?'current':index<step?'done':''} disabled={!editing&&index>step} aria-current={index===step?'step':undefined} onClick={()=>navigate(index)}><span>{index<step&&!editing?<Check size={16}/>:<Icon size={16}/>}</span><small>{t(ar,enLabel)}</small></button>)}</div>}
      {isRecite&&!focusedRecitation&&<div className="entry-stage-title"><span>{t(`المرحلة ${step+1} من ${stages.length}`,`Step ${step+1} of ${stages.length}`)}</span><h3>{t(stages[step][1],stages[step][2])}</h3></div>}
      {isRecite&&!editing&&!focusedRecitation&&step<2&&suggested.length>0&&<section className="fast-entry" aria-label={t('الجدولة السابقة','Previous assignment')}>
        <div className="fast-entry-heading"><CalendarDays size={17}/><strong>{t('المقاطع المقترحة للتسميع','Suggested recitation passages')}</strong></div>
        {suggested.map(field=><p key={field}><b>{field==='memorization'?t('الحفظ','Memorization'):t('المراجعة','Revision')}</b> · {segmentLabel(draft[field],en)}</p>)}
        <button className="btn btn-primary compact" type="button" onClick={acceptAssigned}><Check size={17}/>{t('تأكيد تسميع جميع المقاطع','Confirm all passages were recited')}</button>
      </section>}
      {isRecite&&step<2&&(locked ? <div className="entry-saved-section">
        <strong><CircleCheck size={18}/>{t('مسجّل في سجل اليوم','Already recorded today')}</strong>
        <p>{segmentLabel(base[kind],en)} · {statusText(base[resultKey],t)}</p>
        <button className="btn btn-outline compact" type="button" onClick={()=>setEditing(true)}>{t('تعديل السجل','Edit record')}</button>
      </div> : <>
        {currentSuggestion?.verses&&suggested.includes(kind)?<QuranSuggestionCard portion={currentSuggestion} amount={dayAmount[kind]??dailyEngine?.plan[kind]}/>:null}
        {currentSuggestion?.fromSchedule&&suggested.includes(kind)&&<small>{t('مقاطع من جدول اليوم','Passages from today’s assignment')}</small>}
        {reason&&<p className="hint-line" role="status">{reason==='layout-unavailable'?t('تعذّر تحميل مواضع الآيات. يمكنك الإدخال اليدوي.','Verse positions are unavailable. Manual entry is available.'):
          t('حدّد بداية المسار أو اعتمد المحفوظ السابق لاقتراح أول مقطع.','Set the starting point or confirm prior memorization to get a suggestion.')}</p>}
        {kind==='memorization'&&firstGap?.length&&!ignoreMissing&&<div className="fast-entry">
          <p>{t('يوجد مقطع لم يُسمّع سابقًا. نقترح إكماله قبل متابعة المسار.','A passage was missed. Consider completing it before continuing.')} {segmentLabel(firstGap,en)}</p>
          <div className="chip-row">
            <button className="btn btn-outline compact" type="button" onClick={()=>replaceSuggestion(kind,{amount:dayAmount[kind]})}>{t('إكمال الناقص','Complete gap')}</button>
            <button className="btn btn-outline compact" type="button" onClick={()=>{setIgnoreMissing(true);replaceSuggestion(kind,{ignoreMissing:true,amount:dayAmount[kind]})}}>{t('متابعة المسار','Continue path')}</button>
            <button className="btn btn-outline compact" type="button" onClick={()=>setDefer(dayOffset(data.date,7))}>{t('تأجيل المقطع','Defer passage')}</button>
          </div>
          {defer&&<div className="field-pair"><label>{t('إعادة الاقتراح في','Suggest again on')}<input type="date" min={dayOffset(data.date,1)} value={defer} onChange={e=>setDefer(e.target.value)}/></label>
            <button className="btn btn-outline compact align-end" disabled={deferBusy} type="button" onClick={()=>void deferGap(firstGap)}>{t('حفظ التأجيل','Save deferral')}</button></div>}
        </div>}
        <Segments key={kind} value={draft[kind]} propose={propose(kind)} change={segments=>{
          if(suggested.includes(kind)||draft[resultKey]==='none') {
            setEntry({...entry,suggested:[...suggested.filter(item=>item!==kind),...(segments.length?[kind]:[])],draft:{...manualDraft,[kind]:segments,[resultKey]:'none'}})
            setDirty(true);setError('');setOp(idFor())
          } else update({[kind]:segments,[resultKey]:segments.length?draft[resultKey]:'none'})
        }} label={step===0?t('مقاطع الحفظ الجديد','Memorization segments'):t('مقاطع المراجعة','Revision segments')}/>
        {!!draft[kind].length&&<fieldset className="entry-outcome"><legend>{t('حالة الإنجاز','Completion status')}</legend>{(['complete','partial','none'] as Result[]).map(status=>{
          const chosen = partial===kind?status==='partial':!suggested.includes(kind)&&draft[resultKey]===status
          return <label key={status} className={'check-line '+(chosen?'selected':'')}><input type="radio" name="outcome" checked={chosen}
            onChange={()=>status==='partial'?setPartial(kind):setActual(kind,status==='none'?[]:draft[kind],status)}/>{statusText(status,t)}</label>
        })}</fieldset>}
        {partial===kind&&<PartialVerse key={`partial-${kind}`} segments={draft[kind]} onConfirm={segments=>setActual(kind,segments,'partial')}/>}
        <details><summary>{t('خيارات الاقتراح','Suggestion options')}</summary>
          <div className="field-pair">
            <QuranAmountField label={t('مقدار اليوم فقط','Today’s amount only')} value={dayAmount[kind]} inherited={dailyEngine?.plan[kind]}
              change={amount=>{setDayAmount({...dayAmount,[kind]:amount});replaceSuggestion(kind,{amount,ignoreMissing})}}/>
            <div className="chip-row align-end">
              <button className="btn btn-outline compact" type="button" onClick={()=>replaceSuggestion(kind,{amount:dayAmount[kind],ignoreMissing})}>{t('إعادة الاقتراح','Suggest again')}</button>
              <button className="btn btn-outline compact" type="button" onClick={()=>{setDayAmount({...dayAmount,[kind]:undefined});setIgnoreMissing(false);replaceSuggestion(kind,{preferCurrentSchedule:true})}}>{t('استعادة الاقتراح الأصلي','Restore original suggestion')}</button>
              <button className="btn btn-subtle compact" type="button" onClick={()=>setPlanOpen(true)}>{t('خطة الطالب الدائمة','Student’s long-term plan')}</button>
            </div>
          </div>
        </details>
      </>)}
      {(mode==='schedule'||isRecite&&step===2)&&<>
        <div className="field-pair"><label>{t('موعد الحلقة القادمة','Next circle date')}<input type="date" min={dayOffset(date,1)} value={draft.nextDate} onChange={e=>update({nextDate:e.target.value})}/></label>
          <div className="chip-row align-end">
            <button className="btn btn-outline compact" type="button" onClick={()=>{setRequestedSchedule(true);setError('')}}><Sparkles size={16}/>{t('إعادة الاقتراح','Suggest again')}</button>
            <button className="btn btn-outline compact" type="button" onClick={resetNext}>{t('استعادة الاقتراح الأصلي','Restore original suggestion')}</button>
            <button className="btn btn-subtle compact" type="button" onClick={()=>setPlanOpen(true)}>{t('خطة الطالب الدائمة','Student’s long-term plan')}</button>
          </div>
        </div>
        {preview&&!nextTouched.nextMemorization&&!manualDraft.nextMemorization.length&&<QuranSuggestionCard portion={preview.memorization} amount={dailyEngine?.plan.memorization}/>}
        <Segments value={draft.nextMemorization} propose={propose('memorization',true)} change={v=>update({nextMemorization:v})} label={t('الحفظ المطلوب','Assigned memorization')}/>
        {preview&&!nextTouched.nextReview&&!manualDraft.nextReview.length&&<QuranSuggestionCard portion={preview.review} amount={dailyEngine?.plan.review}/>}
        <Segments value={draft.nextReview} propose={propose('review',true)} change={v=>update({nextReview:v})} label={t('المراجعة المطلوبة','Assigned revision')}/>
      </>}
      {planOpen&&currentStudent&&<div className="fast-entry">
        <div className="fast-entry-heading"><strong>{t('خطة الطالب الدائمة','Student’s long-term plan')}</strong>
          <button className="btn btn-subtle compact" type="button" onClick={()=>setPlanOpen(false)}>{t('إغلاق الخطة','Close plan')}</button></div>
        <QuranPlanForm target={{scope:'student',student:currentStudent}} onSaved={()=>setPlanOpen(false)}/>
      </div>}
      {mode==='attendance'&&<div className="field-pair"><div className="hint-line"><UserCheck size={18}/>{t('يُحتسب التسميع الفعلي حضورًا. الافتراضي عند التحضير بدون تسميع هو الغياب، ويمكن تغيير الحالة.','Actual recitation counts as attendance. With no recitation, the attendance form defaults to absent and can be changed.')}</div>{attendanceField}</div>}
      {(mode==='points'||isRecite&&step===3)&&<>
        {isRecite&&<div className="entry-review">
          <div><span>{t('الحفظ','Memorization')}</span><strong>{segmentLabel(confirmed.memorization,en)||'—'}</strong></div>
          <div><span>{t('المراجعة','Revision')}</span><strong>{segmentLabel(confirmed.review,en)||'—'}</strong></div>
          <div><span>{t('الحفظ المجدول','Scheduled memorization')}</span><strong>{segmentLabel(draft.nextMemorization,en)||'—'}</strong></div>
          <div><span>{t('المراجعة المجدولة','Scheduled revision')}</span><strong>{segmentLabel(draft.nextReview,en)||'—'}</strong></div>
          <div><span>{t('موعد الجدولة','Assignment date')}</span><strong>{draft.nextMemorization.length||draft.nextReview.length?dateLabel(draft.nextDate,en,true):'—'}</strong></div>
          <div><span>{t('الحضور','Attendance')}</span><strong>{statusText(recordedAttendance,t)}</strong></div>
        </div>}
        {isRecite&&attendanceField}
        {pointFields}<div className="points-preview"><Sparkles size={18}/>{t('مجموع نقاط اليوم','Today’s total points')}<strong>{computed}</strong></div>
      </>}
      {error&&<div className="error-box" role="alert">{error}</div>}
    </div>
    <div className="modal-foot entry-foot">
      <button className="btn btn-outline entry-back" type="button" disabled={busy} onClick={()=>{if(isRecite&&!focusedRecitation&&step>0)navigate(step-1);else exit()}}>{isRecite&&!focusedRecitation&&step>0?t('رجوع','Back'):t('إلغاء','Cancel')}</button>
      {isRecite&&step===3&&nextStudent&&<button className="btn btn-outline" type="button" disabled={busy||changedElsewhere} onClick={()=>void save(true)}>{t('حفظ وتسميع التالي','Save and recite next')}</button>}
      <button className="btn btn-primary" type="button" disabled={busy||changedElsewhere} onClick={isRecite&&!focusedRecitation&&step<3&&!editing?advance:()=>void save()}>
        {busy?t('جارٍ الحفظ…','Saving…'):editing?t('حفظ التعديل','Save changes'):isRecite&&!focusedRecitation&&step<3?t('متابعة','Continue'):t('اعتماد وحفظ','Confirm and save')}
        {(!isRecite||focusedRecitation||editing||step===3)&&<Check size={17}/>}
      </button>
    </div>
  </Modal>
}
