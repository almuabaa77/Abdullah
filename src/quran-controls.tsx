import { useState, type FormEvent } from 'react'
import { Info, Sparkles } from 'lucide-react'
import { segmentLabel, surahs, type Circle, type Segment, type Student } from './domain'
import { pageTargets, resolvedPlan, type QuranAmount, type StudentQuranPlan } from './quran/plan'
import type { QuranPortion, SuggestionReason } from './quran/segment-engine'
import { nameFor, useWorkspace } from './ui'

const amountLabels:Record<QuranAmount['unit'],readonly [string,string]> = {
  quarterPage:['ربع وجه','Quarter page'], halfPage:['نصف وجه','Half a page'], threeQuarterPage:['ثلاثة أرباع وجه','Three quarters of a page'],
  fullPage:['وجه كامل','Full page'], twoPages:['وجهان','Two pages'], lines:['عدد أسطر','Lines'], verses:['عدد آيات','Verses'],
  surah:['سورة كاملة','Whole surah'], custom:['مقدار مخصص بالأسطر','Custom line amount'],
} as const
const amountUnits=Object.keys(amountLabels) as Array<QuranAmount['unit']>
function newAmount(unit:QuranAmount['unit']):QuranAmount {
  if (unit==='lines'||unit==='custom'||unit==='verses') return {unit,value:unit==='verses'?10:7.5}
  return {unit}
}

export function QuranAmountField({label,value,change,inherited}:{label:string;value?:QuranAmount;change:(amount?:QuranAmount)=>void;inherited?:QuranAmount}) {
  const {t}=useWorkspace()
  return <div>
    <label>{label}<select value={value?.unit??''} onChange={event=>change(event.target.value?newAmount(event.target.value as QuranAmount['unit']):undefined)}>
      <option value="">{inherited?t('حسب الخطة','From the plan')+' · '+t(...amountLabels[inherited.unit]):t('وراثة الإعداد','Inherit')}</option>
      {amountUnits.map(unit=><option key={unit} value={unit}>{t(...amountLabels[unit])}</option>)}
    </select></label>
    {value&&'value' in value&&<label>{t('المقدار','Amount')}<input aria-label={label+' '+t('المقدار','amount')} type="number"
      min={value.unit==='verses'?1:0.25} max={value.unit==='verses'?150:60} step={value.unit==='verses'?1:0.25} value={value.value||''}
      onChange={event=>change({...value,value:Number(event.target.value)})}/></label>}
  </div>
}

const reasons:Record<SuggestionReason,readonly [string,string]> = {
  continue:['استكمال مسار الحفظ','Continue memorization'], 'short-surah':['إكمال سورة قصيرة','Finish a short surah'],
  'avoid-tail':['تفادي ترك آية قصيرة منفردة','Avoid leaving a short verse alone'], 'long-ayah':['تم اقتراح آية واحدة لطولها','One verse was suggested because of its length'],
  gap:['تعويض مقطع سابق','Fill an earlier gap'], 'review-due':['مراجعة محفوظات مؤكدة بحسب الأولوية','Review confirmed memorization in priority order'],
  'above-plan':['زيادة على مقدار الخطة','Beyond the planned amount'],
}
export function QuranSuggestionCard({portion,amount}:{portion:QuranPortion;amount?:QuranAmount}) {
  const {en,t}=useWorkspace()
  if (!portion.verses) return null
  const format=new Intl.NumberFormat(en?'en':'ar',{maximumFractionDigits:1})
  const chapters=new Set(portion.segments.map(segment=>segment.surah)).size
  const label=amount&&Object.hasOwn(pageTargets,amount.unit)?t(...amountLabels[amount.unit]):undefined
  return <div className="hint-line quran-suggestion">
    <Sparkles size={16} aria-hidden="true"/>
    <div><strong>{t('الاقتراح الذكي','Smart suggestion')}</strong><p>
      {label&&<>{label} · </>}{t(`${format.format(portion.lines)} سطر`,`${format.format(portion.lines)} lines`)} · {t(`${format.format(chapters)} سورة`,`${format.format(chapters)} surahs`)} · {t(`${format.format(portion.verses)} آية`,`${format.format(portion.verses)} verses`)}
    </p></div>
    {portion.reasons.length>0&&<details><summary aria-label={t('سبب الاقتراح','Why this suggestion')}><Info size={17}/></summary>
      <small>{portion.reasons.map(reason=>t(...reasons[reason])).join(en?' · ':'، ')}</small></details>}
  </div>
}

export function QuranRangeEditor({value,onChange}:{value:Segment[];onChange:(value:Segment[])=>void}) {
  const {t,en}=useWorkspace()
  return <div className="segment-group">
    {value.map((segment,index)=><div className="segment-row" key={index}>
      <label>{t('السورة','Surah')}<select value={segment.surah} onChange={event=>onChange(value.map((part,at)=>at===index?{surah:Number(event.target.value),from:1,to:surahs[Number(event.target.value)-1].count}:part))}>
        {surahs.map(s=><option key={s.id} value={s.id}>{en?s.en:s.name}</option>)}
      </select></label>
      <label>{t('من','From')}<input required type="number" min={1} max={surahs[segment.surah-1].count} value={segment.from||''} onChange={event=>onChange(value.map((part,at)=>at===index?{...part,from:Number(event.target.value)}:part))}/></label>
      <label>{t('إلى','To')}<input required type="number" min={segment.from||1} max={surahs[segment.surah-1].count} value={segment.to||''} onChange={event=>onChange(value.map((part,at)=>at===index?{...part,to:Number(event.target.value)}:part))}/></label>
      <button className="btn btn-outline compact" type="button" onClick={()=>onChange(value.filter((_,at)=>at!==index))}>{t('إزالة','Remove')}</button>
    </div>)}
    <button className="btn btn-outline compact" type="button" onClick={()=>{const next=[...surahs].reverse().find(s=>!value.some(part=>part.surah===s.id));if(next)onChange([...value,{surah:next.id,from:1,to:next.count}])}}>
      {t('إضافة محفوظ سابق','Add prior memorization')}
    </button>
  </div>
}

type PlanTarget = {scope:'school'}|{scope:'circle';circle:Circle}|{scope:'student';student:Student}
export function QuranPlanForm({target,onSaved}:{target:PlanTarget;onSaved?:()=>void}) {
  const {data,t,en,post,tell}=useWorkspace()
  const student=target.scope==='student'?target.student:undefined
  const circle=target.scope==='circle'?target.circle:data.circles.find(item=>item.id===student?.circleId)
  const inherited=resolvedPlan(target.scope==='school'?undefined:data.quranPlan,student?circle?.quranPlan:undefined)
  const [plan,setPlan]=useState<StudentQuranPlan>(()=>target.scope==='school'?data.quranPlan??{}:target.scope==='student'?target.student.quranPlan??{}:target.circle.quranPlan??{})
  const [intervals,setIntervals]=useState(plan.intervals?.join(', ')??'')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function submit(event:FormEvent) {
    event.preventDefault()
    setBusy(true);setError('')
    try {
      const values=intervals.trim()?intervals.trim().split(/[،,\s]+/).map(Number):undefined
      await post('quran-plan',{scope:target.scope,studentId:student?.id,circleId:circle?.id,plan:{...plan,intervals:values}})
      tell(t('تم حفظ المسار الذكي','Smart learning plan saved'))
      onSaved?.()
    } catch(e) {setError((e as Error).message)} finally {setBusy(false)}
  }
  const switches=[['shortSurahs','إكمال السور القصيرة','Keep short surahs intact'],['detectMissing','اكتشاف النواقص','Detect gaps'],['automatic','الاقتراح التلقائي','Automatic suggestions']] as const
  return <form className="page-stack quran-plan" onSubmit={submit}>
    <div className="field-pair">
      <QuranAmountField label={t('الحفظ اليومي','Daily memorization')} value={plan.memorization} inherited={inherited.memorization} change={memorization=>setPlan({...plan,memorization})}/>
      <QuranAmountField label={t('المراجعة اليومية','Daily revision')} value={plan.review} inherited={inherited.review} change={review=>setPlan({...plan,review})}/>
    </div>
    <div className="field-pair">
      <label>{t('اتجاه السور','Surah order')}<select value={plan.direction??''} onChange={event=>setPlan({...plan,direction:event.target.value as StudentQuranPlan['direction']||undefined})}>
        <option value="">{inherited.direction==='descending'?t('من الناس باتجاه البقرة (موروث)','An-Nas toward Al-Baqarah (inherited)'):t('ترتيب المصحف (موروث)','Mushaf order (inherited)')}</option>
        <option value="descending">{t('من الناس باتجاه البقرة','An-Nas toward Al-Baqarah')}</option><option value="ascending">{t('ترتيب المصحف','Mushaf order')}</option>
      </select></label>
      <label>{t('هامش المرونة (%)','Flexibility (%)')}<input type="number" min={0} max={50} value={plan.flexibility??''} placeholder={String(inherited.flexibility)}
        onChange={event=>setPlan({...plan,flexibility:event.target.value===''?undefined:Number(event.target.value)})}/></label>
    </div>
    {switches.map(([key,ar,english])=><label key={key}>{t(ar,english)}<select value={plan[key]===undefined?'':String(plan[key])}
      onChange={event=>setPlan({...plan,[key]:event.target.value===''?undefined:event.target.value==='true'})}>
      <option value="">{inherited[key]?t('مفعّل (موروث)','On (inherited)'):t('متوقف (موروث)','Off (inherited)')}</option>
      <option value="true">{t('مفعّل','On')}</option><option value="false">{t('متوقف','Off')}</option>
    </select></label>)}
    <label>{t('فواصل المراجعة بالأيام','Review intervals in days')}<input inputMode="text" value={intervals} placeholder={inherited.intervals.join(', ')} onChange={event=>setIntervals(event.target.value)}/></label>
    {student&&<>
      <div className="field-pair">
        <label>{t('بداية مسار الطالب','Student’s starting surah')}<select value={plan.start?.surah??''} onChange={event=>setPlan({...plan,start:event.target.value?{surah:Number(event.target.value),verse:1}:undefined})}>
          <option value="">{t('تحديد من السجل','Determine from records')}</option>
          {[...surahs].reverse().map(s=><option key={s.id} value={s.id}>{en?s.en:s.name}</option>)}
        </select></label>
        {plan.start&&<label>{t('آية البداية','Starting verse')}<input required type="number" min={1} max={surahs[plan.start.surah-1].count} value={plan.start.verse||''}
          onChange={event=>setPlan({...plan,start:{surah:plan.start!.surah,verse:Number(event.target.value)}})}/></label>}
      </div>
      <details><summary>{t('اعتماد محفوظ الطالب السابق','Confirm prior memorization')}</summary>
        {!!plan.prior?.length&&<p>{segmentLabel(plan.prior,en)}</p>}
        <QuranRangeEditor value={plan.prior??[]} onChange={prior=>setPlan({...plan,prior})}/>
      </details>
      {!!student.quranPlan?.deferred?.length&&<details><summary>{t('المقاطع المؤجلة','Deferred passages')}</summary><ul>{student.quranPlan.deferred.map((entry,index)=><li key={index}>
        {segmentLabel(entry.segments,en)} · <bdi>{entry.until}</bdi></li>)}</ul></details>}
    </>}
    {error&&<div className="error-box" role="alert">{error}</div>}
    <div className="chip-row"><button className="btn btn-primary compact" disabled={busy}>{busy?t('جارٍ الحفظ…','Saving…'):t('حفظ الخطة','Save plan')}</button></div>
  </form>
}

export function QuranPlanSettings() {
  const {data,t,en}=useWorkspace()
  const [scope,setScope]=useState('school')
  const [id,setId]=useState('')
  const circle=data.circles.find(item=>item.id===id)
  const student=data.students.find(item=>item.id===id)
  const target:PlanTarget|undefined=scope==='school'?{scope:'school'}:scope==='circle'?circle&&{scope:'circle',circle}:student&&{scope:'student',student}
  return <section className="page-stack">
    <h3>{t('المسار الذكي للحفظ والمراجعة','Smart Quran Learning Engine')}</h3>
    <div className="field-pair">
      <label>{t('نطاق الخطة','Plan scope')}<select value={scope} onChange={event=>{setScope(event.target.value);setId('')}}>
        <option value="school">{t('الإعدادات العامة','School defaults')}</option><option value="circle">{t('الحلقة','Circle')}</option><option value="student">{t('الطالب','Student')}</option>
      </select></label>
      {scope!=='school'&&<label>{scope==='circle'?t('الحلقة','Circle'):t('الطالب','Student')}<select value={id} onChange={event=>setId(event.target.value)}>
        <option value="">{t('اختر','Select')}</option>
        {scope==='circle'?data.circles.map(item=><option key={item.id} value={item.id}>{item.name}</option>):
          data.students.filter(item=>item.active).map(item=><option key={item.id} value={item.id}>{nameFor(item,en)}</option>)}
      </select></label>}
    </div>
    {target&&<QuranPlanForm key={scope+id} target={target}/>}
  </section>
}
