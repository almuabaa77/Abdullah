import { surahs, validateSegments, type Segment } from '../domain'
import metadata from './madani-layout.json'

export type VerseAddress = { surah:number; verse:number }
type LineSlice = { page:number; line:number; firstWord:number; lastWord:number; fromToken:number; toToken:number; fraction:number }
export type AyahLayout = VerseAddress & {
  index:number; name:string; surahVerses:number; juz:number; hizb:number; lines:LineSlice[]
  amount:number; beginsSurah:boolean; endsSurah:boolean
}

export class QuranLayoutService {
  readonly edition = metadata.edition
  readonly pages = metadata.pages
  readonly chapters = surahs
  readonly offsets = surahs.reduce((offsets, surah) => [...offsets, offsets[offsets.length-1]+surah.count], [0])
  readonly ayahs:AyahLayout[] = []
  readonly pageAyahs = new Map<number,number[]>()
  readonly pageLines = new Map<number,number>()
  readonly chapterLines:number[] = []
  readonly available:boolean

  constructor(data = metadata) {
    this.available = this.load(data)
  }

  private load(data:typeof metadata) {
    const totals = data.lines as Record<string,number>
    if (data.edition!=='madani-hafs-qpc-v1-1405h'||data.pages!==604||data.ayahs!==6236||surahs.length!==114||
      data.verses.length!==this.offsets.at(-1)||data.juzStarts.length!==30||data.hizbStarts.length!==60) return false
    const counted = new Map<number,number>()
    const ayahs:AyahLayout[] = []
    let juz=0,hizb=0
    for (const chapter of surahs) {
      let chapterAmount=0
      for (let verse=1;verse<=chapter.count;verse++) {
        const index=ayahs.length
        if (data.juzStarts[juz+1]===index) juz++
        if (data.hizbStarts[hizb+1]===index) hizb++
        const values=data.verses[index]
        if (!values.length||values.length%3) return false
        const lines:LineSlice[]=[]
        let amount=0, word=1
        for (let part=0;part<values.length;part+=3) {
          const [position,tokens,wordCount]=values.slice(part,part+3)
          const total=totals[position]
          if (![position,tokens,wordCount,total].every(Number.isInteger)||position<0||position>=604*15||
            tokens<1||wordCount<0||wordCount>tokens||total<tokens||part>0&&position<=values[part-3]) return false
          const fraction=tokens/total
          const previousTokens=counted.get(position)??0
          lines.push({page:Math.floor(position/15)+1,line:position%15+1,firstWord:word,lastWord:word+wordCount-1,fromToken:previousTokens+1,toToken:previousTokens+tokens,fraction})
          amount+=fraction
          word+=wordCount
          counted.set(position,previousTokens+tokens)
        }
        chapterAmount+=amount
        ayahs.push({index,surah:chapter.id,verse,name:chapter.name,surahVerses:chapter.count,juz:juz+1,hizb:hizb+1,
          lines,amount,beginsSurah:verse===1,endsSurah:verse===chapter.count})
      }
      this.chapterLines.push(chapterAmount)
    }
    if (counted.size!==Object.keys(totals).length||[...counted].some(([line,total])=>totals[line]!==total)) return false
    for (const ayah of ayahs) {
      for (const page of new Set(ayah.lines.map(line=>line.page))) {
        const entries=this.pageAyahs.get(page)??[]
        entries.push(ayah.index)
        this.pageAyahs.set(page,entries)
      }
    }
    for (const position of counted.keys()) {
      const page=Math.floor(position/15)+1
      this.pageLines.set(page,(this.pageLines.get(page)??0)+1)
    }
    if (this.pageAyahs.size!==604) return false
    this.ayahs.push(...ayahs)
    return true
  }

  index(address:VerseAddress) {
    const chapter=surahs[address.surah-1]
    return chapter&&Number.isInteger(address.verse)&&address.verse>=1&&address.verse<=chapter.count
      ? this.offsets[address.surah-1]+address.verse-1 : undefined
  }

  *indices(segments:readonly Segment[]) {
    for (const segment of segments) {
      const start=this.index({surah:segment.surah,verse:segment.from})
      const end=this.index({surah:segment.surah,verse:segment.to})
      if (start===undefined||end===undefined||end<start) continue
      for (let index=start;index<=end;index++) yield index
    }
  }

  ranges(indices:Iterable<number>) {
    const segments:Segment[]=[]
    for (const index of new Set(indices)) {
      const ayah=this.ayahs[index]
      if (!ayah) continue
      const previous=segments.at(-1)
      if (previous?.surah===ayah.surah&&previous.to+1===ayah.verse) previous.to=ayah.verse
      else segments.push({surah:ayah.surah,from:ayah.verse,to:ayah.verse})
    }
    return validateSegments(segments)
  }

  amount(segments:readonly Segment[]) {
    return [...new Set(this.indices(segments))].reduce((sum,index)=>sum+(this.ayahs[index]?.amount??0),0)
  }

}

export const quranLayout = new QuranLayoutService()
