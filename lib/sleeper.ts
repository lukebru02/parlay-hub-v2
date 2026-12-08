import "server-only";

const BASE = "https://api.sleeper.app/v1";

async function get<T>(path: string, revalidate = 300): Promise<T> {
  const r = await fetch(BASE + path, { next: { revalidate } });
  if (!r.ok) throw new Error(`Sleeper ${path}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

export interface SleeperState {
  week: number;
  season: string;
  season_type: string;
  display_week: number;
}
export interface SleeperLeague {
  name: string;
  season: string;
  status: string;
  total_rosters: number;
  settings: { playoff_week_start: number; playoff_teams: number; last_scored_leg?: number };
}
export interface SleeperUser {
  user_id: string;
  display_name: string;
  avatar: string | null;
  metadata?: { team_name?: string; avatar?: string };
}
export interface SleeperRoster {
  roster_id: number;
  owner_id: string | null;
  settings: { wins: number; losses: number; ties: number; fpts: number; fpts_decimal?: number; fpts_against?: number; fpts_against_decimal?: number };
}
export interface SleeperMatchup {
  roster_id: number;
  matchup_id: number | null;
  points: number;
}

export const sleeper = {
  state: () => get<SleeperState>("/state/nfl", 600),
  league: (id: string) => get<SleeperLeague>(`/league/${id}`, 3600),
  users: (id: string) => get<SleeperUser[]>(`/league/${id}/users`, 3600),
  rosters: (id: string) => get<SleeperRoster[]>(`/league/${id}/rosters`, 300),
  matchups: (id: string, week: number) => get<SleeperMatchup[]>(`/league/${id}/matchups/${week}`, 120),
};

export interface Member {
  userId: string;
  rosterId: number;
  name: string;
  team: string;
  avatar: string | null;
}

/** Join users and rosters into one list of league members. */
export async function members(leagueId: string): Promise<Member[]> {
  const [users, rosters] = await Promise.all([sleeper.users(leagueId), sleeper.rosters(leagueId)]);
  const byId = new Map(users.map((u) => [u.user_id, u]));
  return rosters
    .filter((r) => r.owner_id)
    .map((r) => {
      const u = byId.get(r.owner_id!);
      return {
        userId: r.owner_id!,
        rosterId: r.roster_id,
        name: u?.display_name ?? "?",
        team: (u?.metadata?.team_name || u?.display_name || `Team ${r.roster_id}`).trim(),
        avatar: u?.metadata?.avatar || (u?.avatar ? `https://sleepercdn.com/avatars/thumbs/${u.avatar}` : null),
      };
    });
}
