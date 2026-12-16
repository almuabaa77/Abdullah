import type { QuranPlanPatch, StudentQuranPlan } from './quran/plan'
import type { AssessmentDashboard, AssessmentState } from './assessment-model'
import type { Appearance } from './appearance'
import type { Lesson, LessonHealth, LessonNotice, LessonRestriction, LessonSeries, LessonView } from './lessons'
export type Role = 'teacher' | 'student' | 'parent' | 'admin'
export type Attendance = 'present' | 'absent' | 'leave' | 'excused' | 'pending'
export type Result = 'complete' | 'partial' | 'none'
export type DateKey = string
export type Segment = { surah: number; from: number; to: number }
export type StudentDetails = { age?:number; schoolStage?:string; guardianPhone?:string; address?:string }
export type ChildRequest = { name:string; phone:string }
export type User = { id: string; name: string; phone?: string; role: Role; status: 'active' | 'pending' | 'disabled'; studentId?: string; duplicateOf?: string; address?:string; enrollmentCircleId?:string; studentDetails?:StudentDetails; childRequest?:ChildRequest }
export type AutoExam = { threshold:number; leadDays:number; time:string; place:string }
export const circlePeriods = ['fajr','dhuhr','asr','maghrib','isha'] as const
export type CirclePeriod = typeof circlePeriods[number]
export type Circle = { id: string; name: string; teacherId: string; days: number[]; holidays: string[]; period?:CirclePeriod; meetingTime?:string; autoExam?:AutoExam; quranPlan?:QuranPlanPatch }
export type CircleOption = Pick<Circle,'id'|'name'|'period'|'meetingTime'>
export type Student = StudentDetails & { id: string; name: string; latin?: string; circleId: string; phone?: string; color: number; startingPoints: number; active: boolean; quranPlan?:StudentQuranPlan; quranNewStudent?:true }
export type Daily = {
  studentId: string; date: DateKey; memorization: Segment[]; review: Segment[]
  memorizationStatus: Result; reviewStatus: Result; nextMemorization: Segment[]; nextReview: Segment[]
  nextDate: string; clearedAssignment?:('nextMemorization'|'nextReview')[]; attendance: Attendance; attendanceSource?:'automatic'|'manual'; points: number; bonus: number; note: string
  version?: number; updatedAt?: string; historicalImport?: true; legacyPoints?: number; historicalCircleId?: string
}
export type RecordSection = 'memorization' | 'review' | 'nextMemorization' | 'nextReview' | 'attendance' | 'points' | 'note'
export type RecordEvent = { id: string; studentId: string; circleId: string; date: string; actorId: string; time: string; changes: RecordSection[] }
export const reminderFields = ['memorization','review','attendance'] as const
export type ReminderField = typeof reminderFields[number]
export type RecordReminder = { studentId:string; circleId:string; date:string; field:ReminderField }
export type SentReminder = RecordReminder & { teacherId:string; time:string }
export const announcementAudiences = ['all','circle','student','parent'] as const
export const announcementSources = ['administration','circles','student-affairs'] as const
export type Announcement = { audience:typeof announcementAudiences[number]; source:typeof announcementSources[number]; targetId?:string; publishAt:string; publishedAt?:string; withdrawn?:boolean; dismissedBy?:string[] }
export type Notice = { id: string; kind: string; title: string; en?: string; body: string; bodyEn?: string; time: string; users?: string[]; studentId?: string; recordReminder?:RecordReminder; chatInvitationId?:string; assessmentId?:string; lesson?:LessonNotice; announcement?:Announcement; readBy: string[] }
export const noticeLifetime=24*60*60_000
export const noticeExpiresAt=(notice:Notice)=>Date.parse(notice.announcement?.publishedAt??notice.time)+noticeLifetime

export type Leave = { id: string; studentId: string; date: string; reason: string; status: 'pending' | 'accepted' | 'declined' }
export type Link = { id: string; parentId: string; studentId: string; status: 'pending' | 'accepted' | 'declined' | 'cancelled'; claim?:ChildRequest; createdAt?:string; reviewedAt?:string }
export type Prize = { id: string; name: string; description: string; price: number; stock: number; image?: string; active: boolean }
export type Order = { id: string; studentId: string; prizeId: string; name: string; price: number; status: 'pending' | 'approved' | 'ready' | 'delivered' | 'cancelled'; date: string }
export type ExamExtension = { date:string; reason:string; status:'pending'|'accepted'|'declined' }
export type Exam = { id: string; name: string; date: string; place: string; scope: string; studentIds: string[]; results: Record<string, { score: number; feedback: string }>; time?:string; autoThreshold?:number; circleId?:string; extensions?:Record<string,ExamExtension> }
export type Audit = { time: string; actor: string; action: string; target?: string; before?: number; after?: number }
export type ChatGroup = { audience:'students'|'circle'; posting:'everyone'|'staff'; invites:Record<string,{status:'pending'|'accepted'|'declined'|'left'; at:string}> }
export type ChatContact = {id:string;name:string;role:Role;circleNames:string[]}
export type ChatInvitation = {id:string;title:string;circleName:string;audience:ChatGroup['audience'];posting:ChatGroup['posting']}
export type Chat = { group?:ChatGroup; id: string; circleId?: string; students: string[]; members: string[]; title: string; reports: string[]; pinnedBy: string[]; blockedBy: string[]; messages: Message[]; locked?: boolean; blocked?: boolean }
export type Message = { id: string; from: string; text: string; time: string; reply?: string; readBy: string[]; hiddenAt?: string }
export type ChatCall = {
  id:string; chatId:string; from:string; to:string; mode:'audio'|'video'; status:'ringing'|'accepted'|'declined'|'ended'|'missed';
  startedAt:string; updatedAt:string; offer?:string; answer?:string
}
export function callState(call:ChatCall,now=Date.now()):ChatCall['status'] {
  const age=now-Date.parse(call.updatedAt)
  if(call.status==='ringing'&&age>90_000)return 'missed'
  if(call.status==='accepted'&&age>7_200_000)return 'ended'
  return call.status
}
export function callPeer(chat:Chat,userId:string) {
  if(chat.circleId||chat.locked||chat.blocked||chat.blockedBy.length||chat.members.length!==2||!chat.members.includes(userId))return undefined
  return chat.members.find(id=>id!==userId)
}
export const communicationKeys = ['studentDirect','guardianDirect','circleChat','audio','video','staffDirect','adminDirect'] as const
export type Communication = Record<typeof communicationKeys[number],boolean>
export const defaultCommunication:Communication = {studentDirect:true,guardianDirect:true,circleChat:true,audio:true,video:true,staffDirect:true,adminDirect:true}
export type LegacyArchive = {
  id:string; capturedAt:string; tables:{entity:string;active:number;deleted:number}[];
  files:{id:string;name:string;bytes:number}[]; report:{native:number;review:number};
}
export type LegacyPointReview = {studentId:string;stored:number;ledger:number;movements:number;decision?:{credit:number;reason:string;time:string;actor:string}}
export type LibraryMaterial = { id:string;title:string;description:string;category:string;file?:string;url?:string }
export type State = {
  quranPlan?:QuranPlanPatch;
  legacyPointReviews?:LegacyPointReview[]; materials?:LibraryMaterial[];
  legacyArchive?:LegacyArchive;
  assessments?:AssessmentState;
  appearance?:Appearance; appearanceIcon?:string;
  lessons?:Lesson[]; lessonSeries?:LessonSeries[]; lessonRestrictions?:LessonRestriction[]; lessonHealth?:Omit<LessonHealth,'rtcConfigured'>; lessonTeacherScheduling?:boolean;
  sample: boolean; users: User[]; circles: Circle[]; students: Student[]; daily: Daily[]; closed: string[]
  notices: Notice[]; links: Link[]; prizes: Prize[]; orders: Order[]; exams: Exam[]; leaves: Leave[]
  rules: { memorization: number; review: number; attendance: number; chat: boolean; communication?:Communication }; chats: Chat[]; audit: Audit[]
  operations: string[]; closedAccounts?: string[]; recordEvents?: RecordEvent[]; calls?:ChatCall[]
}
export type View = Omit<State, 'operations' | 'assessments' | 'appearanceIcon' | 'closedAccounts' | 'users' | 'lessons' | 'lessonSeries' | 'lessonRestrictions' | 'lessonHealth'> & { assessmentDashboard?:AssessmentDashboard; users: User[]; lessons?:LessonView[]; lessonHealth?:LessonHealth; user: User | null; date: string; revision: number; phoneEnabled: boolean; clockOffsetMs?:number; recordReminders?:SentReminder[]; chatContacts?:ChatContact[]; chatInvitations?:ChatInvitation[]; verifiedPhone?:string; enrollmentCircles?:CircleOption[]; circleEnrollments?:{id:string;name:string;circleId:string}[]; accountAccess?: 'duplicate' | 'closure-pending' | 'closed' }

export function examDateFor(exam:Exam,studentId:string) {
  const request=exam.extensions?.[studentId]
  return request?.status==='accepted'?request.date:exam.date
}

export function completedVerses(records:Daily[]) {
  const verses=new Set<number>()
  for(const record of records)if(record.memorizationStatus==='complete') {
    for(const segment of record.memorization)for(let verse=segment.from;verse<=segment.to;verse++)verses.add(segment.surah*1000+verse)
  }
  return verses.size
}

export const reminderCooldown = 5 * 60_000
export function needsRecordReminder(record:Daily|undefined,field:ReminderField) {
  return field==='attendance'
    ? !record || record.attendance==='pending' || record.attendance==='absent'
    : !record?.[field].length
}
export function recordReminderMessage(student:string,field:ReminderField,absent:boolean) {
  const missing = {
    memorization:['لم يُسجَّل له الحفظ الجديد','has no new memorization recorded'],
    review:['لم تُسجَّل له المراجعة','has no revision recorded'],
    attendance:absent?['مُسجَّل غائبًا','is marked absent']:['لم يُسجَّل حضوره','has no attendance recorded'],
  }[field]
  return {
    ar:`عزيزي المحفّظ، الطالب «${student}» ${missing[0]}. الرجاء التحقق من السجل وتحديثه عند الحاجة.`,
    en:`Dear teacher, ${student} ${missing[1]}. Please review the record and update it if needed.`,
  }
}

const names = 'الفاتحة البقرة آل_عمران النساء المائدة الأنعام الأعراف الأنفال التوبة يونس هود يوسف الرعد إبراهيم الحجر النحل الإسراء الكهف مريم طه الأنبياء الحج المؤمنون النور الفرقان الشعراء النمل القصص العنكبوت الروم لقمان السجدة الأحزاب سبأ فاطر يس الصافات ص الزمر غافر فصلت الشورى الزخرف الدخان الجاثية الأحقاف محمد الفتح الحجرات ق الذاريات الطور النجم القمر الرحمن الواقعة الحديد المجادلة الحشر الممتحنة الصف الجمعة المنافقون التغابن الطلاق التحريم الملك القلم الحاقة المعارج نوح الجن المزمل المدثر القيامة الإنسان المرسلات النبأ النازعات عبس التكوير الانفطار المطففين الانشقاق البروج الطارق الأعلى الغاشية الفجر البلد الشمس الليل الضحى الشرح التين العلق القدر البينة الزلزلة العاديات القارعة التكاثر العصر الهمزة الفيل قريش الماعون الكوثر الكافرون النصر المسد الإخلاص الفلق الناس'.split(' ')
const roman = 'Al-Fatihah Al-Baqarah Ali_Imran An-Nisa Al-Maidah Al-Anam Al-Araf Al-Anfal At-Tawbah Yunus Hud Yusuf Ar-Rad Ibrahim Al-Hijr An-Nahl Al-Isra Al-Kahf Maryam Ta-Ha Al-Anbiya Al-Hajj Al-Muminun An-Nur Al-Furqan Ash-Shuara An-Naml Al-Qasas Al-Ankabut Ar-Rum Luqman As-Sajdah Al-Ahzab Saba Fatir Ya-Sin As-Saffat Sad Az-Zumar Ghafir Fussilat Ash-Shura Az-Zukhruf Ad-Dukhan Al-Jathiyah Al-Ahqaf Muhammad Al-Fath Al-Hujurat Qaf Adh-Dhariyat At-Tur An-Najm Al-Qamar Ar-Rahman Al-Waqiah Al-Hadid Al-Mujadilah Al-Hashr Al-Mumtahanah As-Saff Al-Jumuah Al-Munafiqun At-Taghabun At-Talaq At-Tahrim Al-Mulk Al-Qalam Al-Haqqah Al-Maarij Nuh Al-Jinn Al-Muzzammil Al-Muddaththir Al-Qiyamah Al-Insan Al-Mursalat An-Naba An-Naziat Abasa At-Takwir Al-Infitar Al-Mutaffifin Al-Inshiqaq Al-Buruj At-Tariq Al-Ala Al-Ghashiyah Al-Fajr Al-Balad Ash-Shams Al-Layl Ad-Duha Ash-Sharh At-Tin Al-Alaq Al-Qadr Al-Bayyinah Az-Zalzalah Al-Adiyat Al-Qariah At-Takathur Al-Asr Al-Humazah Al-Fil Quraysh Al-Maun Al-Kawthar Al-Kafirun An-Nasr Al-Masad Al-Ikhlas Al-Falaq An-Nas'.split(' ')
const counts = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6]
export const surahs = names.map((name, i) => ({ id: i + 1, name: name.replace('_', ' '), en: roman[i].replace('_', ' '), count: counts[i] }))
export const verseCount = (segments: Segment[]) => segments.reduce((sum, item) => sum + item.to - item.from + 1, 0)
export const segmentLabel = (segments: Segment[], en = false) => segments.map(item => `${en ? surahs[item.surah - 1].en : surahs[item.surah - 1].name} ${item.from}–${item.to}`).join(en ? ', ' : '، ')
export function dateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const part = (type: string) => parts.find(x => x.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
export function dayOffset(date: string, days: number) {
  const at = new Date(date + 'T12:00:00Z')
  at.setUTCDate(at.getUTCDate() + days)
  return at.toISOString().slice(0, 10)
}
export function nextCircleDate(date: string, circle?: Circle) {
  for (let i = 1; i < 366; i++) {
    const next = dayOffset(date, i)
    if (circleMeets(next, circle)) return next
  }
  throw new Error('لا يوجد موعد قادم للحلقة')
}
export const circleMeets = (date: string, circle?: Circle) => (!circle || (circle.days.includes(new Date(date + 'T12:00:00Z').getUTCDay()) && !circle.holidays.includes(date)))
export function validateSegments(input: unknown) {
  if (!Array.isArray(input) || input.length > 6236) throw new Error('تحقق من المقاطع المدخلة')
  const segments: Segment[] = []
  const seen = new Map<number,Set<number>>()
  for (const raw of input) {
    const surah = Number(raw?.surah)
    const from = Number(raw?.from)
    const to = Number(raw?.to)
    if (![surah, from, to].every(Number.isInteger) || !surahs[surah - 1] || from < 1 || to < from || to > surahs[surah - 1].count) throw new Error('تحقق من السورة وأرقام الآيات')
    const verses = seen.get(surah) ?? new Set<number>()
    for(let verse=from;verse<=to;verse++) {
      if(verses.has(verse)) throw new Error('تتداخل بعض الآيات في المقاطع المدخلة')
      verses.add(verse)
    }
    seen.set(surah,verses)
    segments.push({ surah, from, to })
  }
  return segments
}
export function expandRange(start: Segment, end: Segment, descending: boolean) {
  const step = descending ? -1 : 1
  if ((end.surah - start.surah) * step < 0 || !surahs[start.surah - 1] || !surahs[end.surah - 1]) throw new Error('تحقق من ترتيب سورتي البداية والنهاية')
  const result: Segment[] = []
  for (let i = start.surah; ; i += step) {
    result.push({ surah: i, from: i === start.surah ? start.from : 1, to: i === end.surah ? end.to : surahs[i - 1].count })
    if (i === end.surah) break
  }
  return validateSegments(result)
}
export function emptyDaily(studentId: string, date: string, circle?: Circle): Daily {
  return { studentId, date, memorization: [], review: [], nextMemorization: [], nextReview: [],
    memorizationStatus: 'none', reviewStatus: 'none', nextDate: circle?.days.length===0?dayOffset(date,1):nextCircleDate(date, circle), attendance: 'pending', points: 0, bonus: 0, note: '' }
}
export function assignmentFor(records: Daily[], studentId: string, date: string) {
  const sources=records.filter(record=>record.studentId===studentId&&record.date<date&&record.nextDate===date
    &&(record.nextMemorization.length||record.nextReview.length||record.clearedAssignment?.length))
    .sort((left,right)=>right.date.localeCompare(left.date))
  const memorization=sources.find(record=>record.nextMemorization.length||record.clearedAssignment?.includes('nextMemorization'))
  const review=sources.find(record=>record.nextReview.length||record.clearedAssignment?.includes('nextReview'))
  if(!sources.length)return undefined
  return {...sources[0],nextMemorization:memorization?.nextMemorization??[],nextReview:review?.nextReview??[]}
}
export function recordedAssignment(records:Daily[],studentId:string,date:string,record?:Daily) {
  const due=assignmentFor(records,studentId,date)
  const field=(key:'nextMemorization'|'nextReview')=>{
    if(record?.[key].length)return {segments:record[key],incoming:false}
    return {segments:due?.[key]??[],incoming:Boolean(due?.[key].length)}
  }
  const nextMemorization=field('nextMemorization'),nextReview=field('nextReview')
  const hasOutgoing=Boolean(record&&(record.nextMemorization.length||record.nextReview.length))
  return {nextMemorization,nextReview,nextDate:hasOutgoing?record!.nextDate:nextMemorization.incoming||nextReview.incoming?date:''}
}
export function recitationAssignment(records:Daily[],studentId:string,date:string,circle?:Circle) {
  const scheduled=assignmentFor(records,studentId,date)
  if(scheduled)return scheduled
  let previous=dayOffset(date,-1)
  for(let skipped=0;skipped<365&&!circleMeets(previous,circle);skipped++)previous=dayOffset(previous,-1)
  return records.find(record=>record.studentId===studentId&&record.date===previous&&(!record.nextDate||record.nextDate<=date)
    &&(record.nextMemorization.length||record.nextReview.length))
}
export function hasCompletedRecitation(record?:Daily) {
  return Boolean(record&&(record.memorization.length&&record.memorizationStatus==='complete'||record.review.length&&record.reviewStatus==='complete'))
}
export function hasRecitation(record:Daily) {
  return Boolean(record.memorization.length&&record.memorizationStatus!=='none'||record.review.length&&record.reviewStatus!=='none')
}
export function resolveAttendance(previous:Daily,next:Daily,explicit:Attendance|undefined,closed:boolean,confirmDefault=false) {
  if(hasRecitation(next)) {
    if(explicit==='present')return {attendance:'present' as const,attendanceSource:'manual' as const}
    if(previous.attendance==='present')return {attendance:previous.attendance,attendanceSource:previous.attendanceSource}
    return {attendance:'present' as const,attendanceSource:'automatic' as const}
  }
  if(explicit&&explicit!=='pending')return {attendance:explicit,attendanceSource:'manual' as const}
  const manual=previous.attendanceSource==='manual'||!previous.attendanceSource&&
    (previous.attendance==='leave'||previous.attendance==='excused'||previous.attendance==='present'&&!hasRecitation(previous)||previous.attendance==='absent'&&hasRecitation(previous))
  if(!explicit&&manual)return {attendance:previous.attendance,attendanceSource:previous.attendanceSource}
  const recited=hasRecitation(next)
  if(!explicit&&!closed&&!confirmDefault&&!recited&&!hasRecitation(previous)&&previous.attendance==='absent') {
    return {attendance:previous.attendance,attendanceSource:previous.attendanceSource}
  }
  const finalized=closed||confirmDefault
  return {attendance:recited?'present' as const:finalized?'absent' as const:'pending' as const,
    attendanceSource:recited||finalized?'automatic' as const:undefined}
}

export function effectiveAttendanceRecord(record:Daily):Daily {
  return record.attendance!=='present'&&hasRecitation(record)
    ? {...record,attendance:'present',attendanceSource:'automatic'} : record
}

export function sameSegments(a: Segment[], b: Segment[]) {
  return a.length===b.length && a.every((segment,index)=>segment.surah===b[index].surah && segment.from===b[index].from && segment.to===b[index].to)
}
export const pointsFor = (record: Daily, rules: State['rules']) => (record.memorizationStatus === 'complete' ? rules.memorization : 0) + (record.reviewStatus === 'complete' ? rules.review : 0) + (record.attendance === 'present' ? rules.attendance : 0) + record.bonus
export const balanceFor = (student: Student, state: Pick<State, 'daily' | 'orders'>) => student.startingPoints + state.daily.filter(x => x.studentId === student.id).reduce((sum, x) => sum + x.points, 0) - state.orders.filter(x => x.studentId === student.id && x.status !== 'cancelled').reduce((sum, x) => sum + x.price, 0)
export const statusFor = (d?: Daily) => {
  if (d?.attendance === 'absent') return 'absent'
  if (d?.attendance === 'leave' || d?.attendance === 'excused') return 'leave'
  if (d?.memorizationStatus === 'complete' && d.reviewStatus === 'complete' && d.attendance === 'present' && (d.nextMemorization.length || d.nextReview.length)) return 'complete'
  if (d && (d.attendance === 'present' || d.memorization.length || d.review.length)) return 'partial'
  return 'pending'
}
export const idFor = () => crypto.randomUUID()

export type RecitationStatus = 'complete' | 'awaiting' | 'partial' | 'absent' | 'leave'
export function recitationStatus(record?: Daily): RecitationStatus {
  if (record?.memorization.length && record.memorizationStatus === 'complete') return 'complete'
  if (record?.memorization.length && record.memorizationStatus === 'partial') return 'partial'
  if (record?.attendance === 'absent') return 'absent'
  if (record?.attendance === 'leave' || record?.attendance === 'excused') return 'leave'
  return 'awaiting'
}
export const isRecitationDue = (record?: Daily) => ['awaiting', 'partial'].includes(recitationStatus(record))
