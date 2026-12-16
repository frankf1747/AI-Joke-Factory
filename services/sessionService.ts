import { apiRequest } from './apiClient';
import type {
  ApiActiveRoundResponse,
  ApiSessionJoinRequest,
  ApiSessionJoinResponse,
  ApiSessionMeResponse,
} from '../types';

export const sessionService = {
  join(body: ApiSessionJoinRequest): Promise<ApiSessionJoinResponse> {
    return apiRequest<ApiSessionJoinResponse>('/v1/session/join', { method: 'POST', body });
  },

  me(): Promise<ApiSessionMeResponse> {
    return apiRequest<ApiSessionMeResponse>('/v1/session/me', { method: 'GET' });
  },

  /** This pair's guided walkthrough opened (STARTED) or is over (DONE), for the instructor's count. */
  walkthrough(status: 'STARTED' | 'DONE'): Promise<unknown> {
    return apiRequest<unknown>('/v1/session/walkthrough', { method: 'POST', body: { status } });
  },

  activeRound(): Promise<ApiActiveRoundResponse> {
    return apiRequest<ApiActiveRoundResponse>('/v1/rounds/active', { method: 'GET' });
  },
};


