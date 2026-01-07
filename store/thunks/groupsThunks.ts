import { createAsyncThunk } from '@reduxjs/toolkit';
import { apiClient } from '@/api/axiosConfig';
import { API_ENDPOINTS } from '@/api/constants';

// Groups interfaces will be added here when APIs are defined
export interface Group {
  // Will be defined based on API response
  [key: string]: any;
}

export interface GroupsResponse {
  // Will be defined based on API response
  [key: string]: any;
}

/**
 * Fetch groups
 * TODO: Update endpoint and response type when API is provided
 */
export const fetchGroups = createAsyncThunk<
  GroupsResponse,
  void,
  { rejectValue: string }
>(
  'groups/fetchGroups',
  async (_, { rejectWithValue }) => {
    console.log('👥 [Groups Thunk] Fetching groups...', {
      timestamp: new Date().toISOString(),
    });

    try {
      // TODO: Update endpoint when API is provided
      const response = await apiClient.get<GroupsResponse>('/groups');
      const data = response.data;

      console.log('✅ [Groups Thunk] Groups fetched successfully', {
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Groups Thunk] Fetch groups failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching groups');
    }
  }
);
