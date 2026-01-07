import { createAsyncThunk } from '@reduxjs/toolkit';
import { apiClient } from '@/api/axiosConfig';
import { API_ENDPOINTS } from '@/api/constants';

export interface Agent {
  agentId: string;
  name: string;
  persona: string;
  status: string;
  created_utc: string;
  subtype: string;
  context: {
    latestSummary: string | null;
    latestMetaSummary: string | null;
    reminders: Reminder[];
  };
}

export interface Reminder {
  reminderId: string;
  userId: string;
  agentId: string;
  chatId: string;
  title: string;
  description: string;
  eventDate: string;
  type: string;
  isUserRelated: boolean;
  status: string;
  notifyDaysBefore: number;
  mentioned: boolean;
  created_utc: string;
  updated_utc: string;
}

export interface BasicInfo {
  userId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  displayName: string;
  email: string;
}

export interface ProfileResponse {
  basicInfo: BasicInfo;
  agents: {
    therapist: Agent[];
    counselor: Agent[];
    friend: Agent[];
    custom: Agent[];
  };
}

/**
 * Fetch user profile
 * This is a protected endpoint that requires Bearer token
 */
export const fetchProfile = createAsyncThunk<
  ProfileResponse,
  void,
  { rejectValue: string }
>(
  'profile/fetchProfile',
  async (_, { rejectWithValue }) => {
    console.log('📋 [Profile Thunk] Fetching profile...', {
      endpoint: API_ENDPOINTS.AUTH.PROFILE,
      timestamp: new Date().toISOString(),
    });

    try {
      // Make API call using axios (interceptors handle errors and add Bearer token automatically)
      const response = await apiClient.get<ProfileResponse>(API_ENDPOINTS.AUTH.PROFILE);
      
      const data = response.data;
      
      console.log('✅ [Profile Thunk] Profile fetched successfully', {
        userId: data.basicInfo?.userId,
        displayName: data.basicInfo?.displayName,
        therapistAgents: data.agents?.therapist?.length || 0,
        counselorAgents: data.agents?.counselor?.length || 0,
        friendAgents: data.agents?.friend?.length || 0,
        customAgents: data.agents?.custom?.length || 0,
        timestamp: new Date().toISOString(),
      });
      
      return data;
    } catch (error) {
      // Error is already handled by axios interceptor and formatted as Error
      // Just extract the message
      console.error('❌ [Profile Thunk] Profile fetch failed', {
        endpoint: API_ENDPOINTS.AUTH.PROFILE,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching profile');
    }
  }
);
