import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { fetchProfile, ProfileResponse, BasicInfo, Agent } from '../thunks/profileThunks';

export interface ProfileState {
  basicInfo: BasicInfo | null;
  agents: {
    therapist: Agent[];
    counselor: Agent[];
    friend: Agent[];
    custom: Agent[];
  };
  isLoading: boolean;
  error: string | null;
  lastFetched: string | null;
}

const initialState: ProfileState = {
  basicInfo: null,
  agents: {
    therapist: [],
    counselor: [],
    friend: [],
    custom: [],
  },
  isLoading: false,
  error: null,
  lastFetched: null,
};

const profileSlice = createSlice({
  name: 'profile',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearProfile: (state) => {
      state.basicInfo = null;
      state.agents = {
        therapist: [],
        counselor: [],
        friend: [],
        custom: [],
      };
      state.lastFetched = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch profile
      .addCase(fetchProfile.pending, (state) => {
        console.log('⏳ [Profile Slice] Fetch profile pending...');
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchProfile.fulfilled, (state, action) => {
        console.log('✅ [Profile Slice] Profile fetched', {
          userId: action.payload.basicInfo?.userId,
          displayName: action.payload.basicInfo?.displayName,
        });
        state.isLoading = false;
        state.basicInfo = action.payload.basicInfo;
        state.agents = action.payload.agents;
        state.error = null;
        state.lastFetched = new Date().toISOString();
      })
      .addCase(fetchProfile.rejected, (state, action) => {
        console.error('❌ [Profile Slice] Profile fetch rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError, clearProfile } = profileSlice.actions;
export default profileSlice.reducer;
