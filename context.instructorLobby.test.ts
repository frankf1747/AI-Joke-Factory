import { describe, it, expect, vi } from 'vitest';
import { PairSwapError, normalizeInstructorLobby, patchTwoPairs, swapTeamPairs } from './context';
import type { ApiInstructorLobbyResponse, UserId } from './types';
import type { MoveBody, PairMove } from './services/teamSeats';

/* GET /lobby returns ports.LobbySnapshot, which has no json tags: Go sends
   PascalCase keys, except the nested domain.Team (id/name/created_at). Empty
   rosters arrive as null. The mock backend still sends the older snake_case
   shape, so the normalizer reads both. */
describe('normalizeInstructorLobby', () => {
  const go: ApiInstructorLobbyResponse = {
    RoundID: 4,
    Summary: { Waiting: 1, Assigned: 2, Dropped: 0, TeamCount: 1 },
    Teams: [{
      Team: { id: 3, name: 'Team 3', created_at: '2026-01-12T10:10:00Z' },
      Members: [{ UserID: 12, DisplayName: 'Alice', Role: 'JM', Walkthrough: 'DONE' }, { UserID: 13, DisplayName: 'Bo', Role: 'MARKETING' }],
    }],
    Unassigned: [{ UserID: 20, DisplayName: 'Carol', Status: 'WAITING' }],
  };

  it('reads the PascalCase snapshot Go sends, wrapped in data', () => {
    const out = normalizeInstructorLobby({ data: go }, null);
    expect(out.round_id).toBe(4);
    expect(out.summary).toEqual({ waiting: 1, assigned: 2, dropped: 0, team_count: 1 });
    expect(out.teams).toEqual([{
      team: { id: 3, name: 'Team 3', created_at: '2026-01-12T10:10:00Z' },
      members: [
        { user_id: 12, display_name: 'Alice', role: 'JM', walkthrough: 'DONE' },
        { user_id: 13, display_name: 'Bo', role: 'MARKETING', walkthrough: '' },
      ],
    }]);
    expect(out.unassigned).toEqual([{ user_id: 20, display_name: 'Carol', status: 'WAITING' }]);
    expect(out.customers).toEqual([]);
  });

  it('reads null rosters as empty and falls back to the given round id', () => {
    const out = normalizeInstructorLobby({ Summary: { Waiting: 0, Assigned: 0, Dropped: 0, TeamCount: 0 }, Teams: null, Unassigned: null }, 9);
    expect(out.round_id).toBe(9);
    expect(out.teams).toEqual([]);
    expect(out.unassigned).toEqual([]);
  });

  it('still reads the mock backend\'s snake_case lobby, customers included', () => {
    const out = normalizeInstructorLobby({
      round_id: 1,
      summary: { waiting: 0, assigned: 3, dropped: 0, team_count: 1, customer_count: 1 },
      teams: [{ team: { id: 1, name: 'Team 1' }, members: [{ user_id: 5, display_name: 'Dee', role: 'JM' }] }],
      customers: [{ user_id: 6, display_name: 'Eve', role: 'CUSTOMER' }],
      unassigned: [],
    }, null);
    expect(out.teams[0].members[0]).toEqual({ user_id: 5, display_name: 'Dee', role: 'JM', walkthrough: '' });
    expect(out.customers).toEqual([{ user_id: 6, display_name: 'Eve', role: 'CUSTOMER' }]);
  });

  it('survives an empty or missing body', () => {
    for (const raw of [null, undefined, {}]) {
      const out = normalizeInstructorLobby(raw, 2);
      expect(out.teams).toEqual([]);
      expect(out.customers).toEqual([]);
      expect(out.unassigned).toEqual([]);
    }
  });
});

/** The error a call rejects with; fails the test if it resolves. */
const failure = (p: Promise<unknown>): Promise<PairSwapError> =>
  p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e as PairSwapError);

/* ⇄ on a team card: PATCH /users/:uid takes one pair at a time and the backend
   keeps no (team, role) uniqueness, so the swap is two PATCHes. The second
   response is the new lobby; if the second fails, the first is put back so the
   team never keeps two pairs of one role. */
describe('swapTeamPairs', () => {
  const members = [
    { user_id: 12 as UserId, display_name: 'ama_kenji', role: 'JM' as const },
    { user_id: 13 as UserId, display_name: 'noor_ben', role: 'MARKETING' as const },
  ];

  it('sends two PATCHes with the roles flipped, never QC, and returns the second response', async () => {
    const patch = vi.fn(async (uid: UserId) => ({ from: uid }));
    const out = await swapTeamPairs(patch, members);
    expect(patch.mock.calls).toEqual([
      [12, { status: 'ASSIGNED', role: 'MARKETING' }],
      [13, { status: 'ASSIGNED', role: 'JM' }],
    ]);
    expect(JSON.stringify(patch.mock.calls)).not.toContain('QC');
    expect(out).toEqual({ from: 13 });
  });

  it('reads the legacy QC as Marketing and still sends MARKETING or JM only', async () => {
    const patch = vi.fn(async () => undefined);
    await swapTeamPairs(patch, [{ ...members[0], role: 'QC' }, { ...members[1], role: 'JM' }]);
    expect(patch.mock.calls).toEqual([
      [12, { status: 'ASSIGNED', role: 'JM' }],
      [13, { status: 'ASSIGNED', role: 'MARKETING' }],
    ]);
  });

  it('restores the first pair with a third PATCH when the second fails, and still rejects', async () => {
    const patch = vi.fn(async (uid: UserId) => {
      if (uid === 13) throw new Error('second failed');
      return undefined;
    });
    const err = await failure(swapTeamPairs(patch, members));
    expect(err).toBeInstanceOf(PairSwapError);
    expect(err.message).toBe('second failed');
    expect(err.reverted).toBe(true);
    expect(patch.mock.calls).toEqual([
      [12, { status: 'ASSIGNED', role: 'MARKETING' }],
      [13, { status: 'ASSIGNED', role: 'JM' }],
      [12, { status: 'ASSIGNED', role: 'JM' }],
    ]);
  });

  it('says so when the revert fails too, so the screen does not claim the team kept its roles', async () => {
    let calls = 0;
    const patch = vi.fn(async () => {
      calls += 1;
      if (calls > 1) throw new Error(`call ${calls} failed`);
      return undefined;
    });
    const err = await failure(swapTeamPairs(patch, members));
    expect(err).toBeInstanceOf(PairSwapError);
    expect(err.reverted).toBe(false);
    expect(patch).toHaveBeenCalledTimes(3);
  });

  it('sends nothing unless the team has exactly two pairs', async () => {
    const patch = vi.fn(async () => undefined);
    await swapTeamPairs(patch, [members[0]]);
    expect(patch).not.toHaveBeenCalled();
  });
});

/* A drop onto an occupied slot: the dragged pair takes the slot, the occupant
   takes the dragged pair's old seat. Same pattern as the role swap. */
describe('patchTwoPairs', () => {
  const first: PairMove & { undo: MoveBody } = {
    userId: 20,
    body: { status: 'ASSIGNED', role: 'MARKETING', team_id: 3 },
    undo: { status: 'WAITING', team_id: null },
  };
  const second: PairMove = { userId: 13, body: { status: 'WAITING', team_id: null } };

  it('moves the dragged pair, then the occupant, and returns the second response', async () => {
    const patch = vi.fn(async (uid: number) => ({ from: uid }));
    expect(await patchTwoPairs(patch, first, second)).toEqual({ from: 13 });
    expect(patch.mock.calls).toEqual([[20, first.body], [13, second.body]]);
  });

  it('puts the dragged pair back when the occupant\'s move fails', async () => {
    const patch = vi.fn(async (uid: number, body: unknown) => {
      if (uid === 13) throw new Error('no');
      return body;
    });
    const err = await failure(patchTwoPairs(patch, first, second));
    expect(err.reverted).toBe(true);
    expect(patch.mock.calls).toEqual([[20, first.body], [13, second.body], [20, first.undo]]);
  });
});
