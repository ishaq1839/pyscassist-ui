import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { fetchGroups } from '../thunks/groupsThunks';

export interface GroupsState {
  groups: any[]; // Will be typed properly when API response is known
  isLoading: boolean;
  error: string | null;
  lastFetched: string | null;
}

const initialState: GroupsState = {
  groups: [],
  isLoading: false,
  error: null,
  lastFetched: null,
};

const groupsSlice = createSlice({
  name: 'groups',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearGroups: (state) => {
      state.groups = [];
      state.lastFetched = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch groups
      .addCase(fetchGroups.pending, (state) => {
        console.log('⏳ [Groups Slice] Fetch groups pending...');
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchGroups.fulfilled, (state, action) => {
        console.log('✅ [Groups Slice] Groups fetched', {
          groupCount: action.payload?.groups?.length || 0,
        });
        state.isLoading = false;
        // TODO: Update based on actual API response structure
        state.groups = action.payload?.groups || [];
        state.error = null;
        state.lastFetched = new Date().toISOString();
      })
      .addCase(fetchGroups.rejected, (state, action) => {
        console.error('❌ [Groups Slice] Fetch groups rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError, clearGroups } = groupsSlice.actions;
export default groupsSlice.reducer;
