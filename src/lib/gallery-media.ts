export const categories = {
  "team-photo":"ภาพทีม", matchday:"วันแข่งขัน", "team-spirit":"ทีมสปิริต", sideline:"ข้างสนาม",
  community:"กิจกรรมชมรม", training:"ฝึกซ้อม", other:"อื่น ๆ",
} as const;
export const placements = {
  "home.hero":"ภาพเปิดหน้าแรก", "life.feature":"Life at KSW · ภาพหลัก",
  "life.sideline":"Life at KSW · ข้างสนาม", "life.community":"Life at KSW · กิจกรรมชมรม",
} as const;
export type Slot = keyof typeof placements;
export type Draft = {slot:Slot; asset_id:string|null; revision:number};
export type Asset = {id:string;title:string;category:string;image_url:string;thumbnail_url:string|null;
  media_state:"ready"|"archived";media_revision:number};
export type Library = {items:Asset[];slots:Draft[]};
export type MediaResult<T=undefined> = {ok:true;data:T}|{ok:false;error:string};
export const uuid=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
export const revision=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0;

export function filterMedia(items:Asset[],query:string,category:string){
  const q=query.trim().toLocaleLowerCase();
  return items.filter(item=>(!category||item.category===category)&&item.title.toLocaleLowerCase().includes(q));
}
