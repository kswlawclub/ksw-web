import { compareTeamsByName } from "@/lib/team-sort";

export type TeamClass = "real" | "test";
export type RegistryTeam = {
  id:string; name:string; short_name:string|null; logo_url:string|null;
  is_ksw:boolean; is_active:boolean; created_at:string|null; classification?:TeamClass|null;
};
export type TeamFilters = {
  search:string; kind:"nonTest"|"all"|TeamClass|"unknown"; affiliation:"all"|"ksw"|"general";
  status:"all"|"active"|"inactive"; sort:"name"|"newest"|"oldest";
};
export const initialFilters: TeamFilters = {search:"",kind:"nonTest",affiliation:"all",status:"all",sort:"name"};
export function registerView(teams:RegistryTeam[],filters:TeamFilters,requested:number) {
  const counts={real:0,test:0,unknown:0};
  const q=filters.search.trim().toLocaleLowerCase();
  const matches=teams.filter(t=>{
    const k=t.classification??"unknown"; counts[k]++;
    return (filters.kind==="all" || (filters.kind==="nonTest"?k!=="test":filters.kind===k))
      && (filters.affiliation==="all" || !!t.is_ksw===(filters.affiliation==="ksw"))
      && (filters.status==="all" || !!t.is_active===(filters.status==="active"))
      && (!q || [t.name,t.short_name].some(v=>v?.toLocaleLowerCase().includes(q)));
  }).sort((a,b)=>{
    if(filters.sort!=="name"){
      if(!a.created_at!==!b.created_at)return a.created_at?-1:1;
      const diff=Date.parse(a.created_at??"")-Date.parse(b.created_at??"");
      if(diff)return filters.sort==="newest"?-diff:diff;
    }
    return compareTeamsByName(a,b);
  });
  const pages=Math.max(1,Math.ceil(matches.length/20)),page=Math.min(pages,Math.max(1,requested));
  return {counts,total:matches.length,pages,page,rows:matches.slice((page-1)*20,page*20)};
}
