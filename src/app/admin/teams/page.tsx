import CompetitionTeamWorkspace from "./competition-team-workspace";
import { TeamRegister } from "./team-register";

export default async function AdminTeamsPage({searchParams}:{searchParams:Promise<{competition?:string|string[]}>}){
  const {competition}=await searchParams;
  const id=(Array.isArray(competition)?competition[0]:competition)?.trim();
  return id ? <CompetitionTeamWorkspace key={id} contextCompetitionId={id}/> : <TeamRegister/>;
}
