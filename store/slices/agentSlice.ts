import { createSlice } from '@reduxjs/toolkit';
import {
  AgentDetail,
  AgentListItem,
  createAgent,
  fetchAgentDetail,
  fetchAgents,
  fetchPersonaTypes,
  PersonaType,
  updateAgentAvatar,
} from '../thunks/agentThunks';

export interface AgentState {
  agents: AgentListItem[];
  currentAgent: AgentDetail | null;
  personaTypes: PersonaType[];
  isLoading: boolean;
  isLoadingPersonaTypes: boolean;
  isCreating: boolean;
  error: string | null;
  createSuccess: boolean;
}

const initialState: AgentState = {
  agents: [],
  currentAgent: null,
  personaTypes: [],
  isLoading: false,
  isLoadingPersonaTypes: false,
  isCreating: false,
  error: null,
  createSuccess: false,
};

const agentSlice = createSlice({
  name: 'agent',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearAgent: (state) => {
      state.currentAgent = null;
      state.error = null;
    },
    clearCreateSuccess: (state) => {
      state.createSuccess = false;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch persona types
      .addCase(fetchPersonaTypes.pending, (state) => {
        console.log('⏳ [Agent Slice] Fetch persona types pending...');
        state.isLoadingPersonaTypes = true;
        state.error = null;
      })
      .addCase(fetchPersonaTypes.fulfilled, (state, action) => {
        console.log('✅ [Agent Slice] Persona types fetched', {
          count: action.payload.personaTypes?.length || 0,
        });
        state.isLoadingPersonaTypes = false;
        state.personaTypes = action.payload.personaTypes || [];
        state.error = null;
      })
      .addCase(fetchPersonaTypes.rejected, (state, action) => {
        console.error('❌ [Agent Slice] Fetch persona types rejected', {
          error: action.payload,
        });
        state.isLoadingPersonaTypes = false;
        state.error = action.payload as string;
      })
      // Fetch agents list
      .addCase(fetchAgents.pending, (state) => {
        console.log('⏳ [Agent Slice] Fetch agents pending...');
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchAgents.fulfilled, (state, action) => {
        console.log('✅ [Agent Slice] Agents fetched', {
          agentCount: action.payload.agents?.length || 0,
        });
        state.isLoading = false;
        state.agents = action.payload.agents || [];
        state.error = null;
      })
      .addCase(fetchAgents.rejected, (state, action) => {
        console.error('❌ [Agent Slice] Fetch agents rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Create agent
      .addCase(createAgent.pending, (state) => {
        console.log('⏳ [Agent Slice] Create agent pending...');
        state.isCreating = true;
        state.error = null;
        state.createSuccess = false;
      })
      .addCase(createAgent.fulfilled, (state, action) => {
        console.log('✅ [Agent Slice] Agent created', {
          agentId: action.payload.agent?.agentId,
          name: action.payload.agent?.name,
        });
        state.isCreating = false;
        state.createSuccess = true;
        // Add new agent to the list
        const newAgent: AgentListItem = {
          agentId: action.payload.agent.agentId,
          userId: action.payload.agent.userId,
          name: action.payload.agent.name,
          persona: action.payload.agent.persona,
          personaType: action.payload.agent.personaType,
          status: action.payload.agent.status,
          memorySummary: action.payload.agent.memorySummary,
          emotionalPatterns: action.payload.agent.emotionalPatterns,
          created_utc: action.payload.agent.created_utc,
          updated_utc: action.payload.agent.updated_utc,
          knownUsersCount: action.payload.agent.knownUsersCount,
          knownAgentsCount: action.payload.agent.knownAgentsCount,
          avatarUrl: action.payload.agent.avatarUrl,
          avatarConfig: action.payload.agent.avatarConfig,
        };
        state.agents.push(newAgent);
        state.error = null;
      })
      .addCase(createAgent.rejected, (state, action) => {
        console.error('❌ [Agent Slice] Create agent rejected', {
          error: action.payload,
        });
        state.isCreating = false;
        state.createSuccess = false;
        state.error = action.payload as string;
      })
      // Fetch agent detail
      .addCase(fetchAgentDetail.pending, (state) => {
        console.log('⏳ [Agent Slice] Fetch agent detail pending...');
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchAgentDetail.fulfilled, (state, action) => {
        console.log('✅ [Agent Slice] Agent detail fetched', {
          agentId: action.payload.agent?.agentId,
          name: action.payload.agent?.name,
        });
        state.isLoading = false;
        state.currentAgent = action.payload.agent;
        state.error = null;
      })
      .addCase(fetchAgentDetail.rejected, (state, action) => {
        console.error('❌ [Agent Slice] Fetch agent detail rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Update agent avatar
      .addCase(updateAgentAvatar.pending, (state) => {
        console.log('⏳ [Agent Slice] Update agent avatar pending...');
        state.isLoading = true;
        state.error = null;
      })
      .addCase(updateAgentAvatar.fulfilled, (state, action) => {
        console.log('✅ [Agent Slice] Agent avatar updated', {
          agentId: action.payload.agent?.agentId,
          hasAvatar: !!action.payload.agent?.avatarUrl,
          avatarUrl: action.payload.agent?.avatarUrl,
        });
        state.isLoading = false;
        // Update current agent with new avatar data (top-level fields)
        if (state.currentAgent && action.payload.agent) {
          state.currentAgent = {
            ...state.currentAgent,
            avatarUrl: action.payload.agent.avatarUrl,
            avatarConfig: action.payload.agent.avatarConfig,
          };
        } else {
          state.currentAgent = action.payload.agent;
        }
        // Update avatar in agents list if current agent is in the list
        const agentIndex = state.agents.findIndex(
          (a) => a.agentId === action.payload.agent?.agentId
        );
        if (agentIndex !== -1 && action.payload.agent) {
          state.agents[agentIndex] = {
            ...state.agents[agentIndex],
            avatarUrl: action.payload.agent.avatarUrl,
            avatarConfig: action.payload.agent.avatarConfig,
          };
        }
        state.error = null;
      })
      .addCase(updateAgentAvatar.rejected, (state, action) => {
        console.error('❌ [Agent Slice] Update agent avatar rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError, clearAgent, clearCreateSuccess } = agentSlice.actions;
export default agentSlice.reducer;
