import { apiClient } from '@/api/axiosConfig';
import { API_ENDPOINTS } from '@/api/constants';
import { createAsyncThunk } from '@reduxjs/toolkit';

// Avatar data interface - matches backend API structure
export interface AvatarData {
  avatarUrl: string;             // URL to the avatar (Ready Player Me URL or custom)
  avatarConfig: {
    readyPlayerMeId: string;     // Ready Player Me avatar ID
    customization: {
      gender?: string;
      outfit?: string;
      hair?: string;
      skinColor?: string;
      // Any other customization fields
      [key: string]: any;
    };
  };
  // Additional custom fields can be added here
  [key: string]: any;
}

// Helper interface for display purposes (derived from AvatarData)
export interface AvatarDisplayData {
  avatarUrl: string;
  thumbnailUrl?: string;         // For preview/thumbnail display
  readyPlayerMeId?: string;
  customization?: Record<string, any>;
}

export interface AgentDetail {
  agentId: string;
  userId: string;
  name: string;
  persona: string;
  personaType: string;
  status: string;
  memorySummary: string;
  emotionalPatterns: Record<string, any>;
  created_utc: string;
  updated_utc: string;
  selfProfile: {
    personalInfo: {
      hobbies: string[];
      values: string[];
      interests: string[];
    };
    preferences: {
      methods: string[];
      style: string[];
      approach: string[];
    };
    permanentTraits: Record<string, any>;
    traits: string[];
    dislikes: string[];
    learnedFromChats: string[];
    likes: string[];
    lastUpdated_utc: string;
    experience: string;
  };
  knownUsersCount: number;
  knownAgentsCount: number;
  // Avatar fields at top level (matching backend response structure)
  avatarUrl?: string;
  avatarConfig?: {
    readyPlayerMeId: string;
    customization: Record<string, any>;
  };
}

export interface AgentDetailResponse {
  agent: AgentDetail;
}

// Agent list item (from GET /agent)
export interface AgentListItem {
  agentId: string;
  userId: string;
  name: string;
  persona: string;
  personaType: string;
  status: string;
  memorySummary: string;
  emotionalPatterns: Record<string, any>;
  created_utc: string;
  updated_utc: string;
  knownUsersCount: number;
  knownAgentsCount: number;
  // Avatar fields at top level (matching backend response)
  avatarUrl?: string;
  avatarConfig?: {
    readyPlayerMeId: string;
    customization: Record<string, any>;
  };
  // Legacy support
  avatar?: AvatarData;
}

// Agent list response (from GET /agent)
export interface AgentListResponse {
  agents: AgentListItem[];
}

// Persona type interface
export interface PersonaType {
  type: string;
  name: string;
  description: string;
}

// Persona types response
export interface PersonaTypesResponse {
  personaTypes: PersonaType[];
}

// Create agent request
export interface CreateAgentRequest {
  name: string;
  personaType: string;
  persona?: string; // Optional persona field for custom agents
  avatar?: AvatarData; // Optional avatar data
}

// Create agent response (from POST /agent)
export interface CreateAgentResponse {
  agent: AgentDetail;
  message: string;
}

/**
 * Fetch persona types
 */
export const fetchPersonaTypes = createAsyncThunk<
  PersonaTypesResponse,
  void,
  { rejectValue: string }
>(
  'agent/fetchPersonaTypes',
  async (_, { rejectWithValue }) => {
    console.log('👤 [Agent Thunk] Fetching persona types...', {
      endpoint: API_ENDPOINTS.AGENT.PERSONA_TYPES,
      timestamp: new Date().toISOString(),
    });

    try {
      const response = await apiClient.get<PersonaTypesResponse>(
        API_ENDPOINTS.AGENT.PERSONA_TYPES
      );
      const data = response.data;

      console.log('✅ [Agent Thunk] Persona types fetched successfully', {
        count: data.personaTypes?.length || 0,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Agent Thunk] Failed to fetch persona types', {
        endpoint: API_ENDPOINTS.AGENT.PERSONA_TYPES,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching persona types');
    }
  }
);

/**
 * Fetch list of agents
 */
export const fetchAgents = createAsyncThunk<
  AgentListResponse,
  void,
  { rejectValue: string }
>(
  'agent/fetchAgents',
  async (_, { rejectWithValue }) => {
    console.log('👤 [Agent Thunk] Fetching agents list...', {
      endpoint: API_ENDPOINTS.AGENT.LIST,
      timestamp: new Date().toISOString(),
    });

    try {
      const response = await apiClient.get<AgentListResponse>(API_ENDPOINTS.AGENT.LIST);
      const data = response.data;

      console.log('✅ [Agent Thunk] Agents list fetched successfully', {
        agentCount: data.agents?.length || 0,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Agent Thunk] Failed to fetch agents list', {
        endpoint: API_ENDPOINTS.AGENT.LIST,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching agents list');
    }
  }
);

/**
 * Create a new agent
 */
export const createAgent = createAsyncThunk<
  CreateAgentResponse,
  CreateAgentRequest,
  { rejectValue: string }
>(
  'agent/createAgent',
  async (formData: CreateAgentRequest, { rejectWithValue }) => {
    console.log('👤 [Agent Thunk] Creating agent...', {
      endpoint: API_ENDPOINTS.AGENT.CREATE,
      name: formData.name,
      personaType: formData.personaType,
      timestamp: new Date().toISOString(),
    });

    try {
      // Build payload matching backend API structure
      // If avatar is provided, include avatarUrl and avatarConfig fields
      const payload: any = {
        name: formData.name.trim(),
        personaType: formData.personaType.trim(),
        ...(formData.persona ? { persona: formData.persona.trim() } : {}),
      };

      // Add avatar data if provided (matching backend API structure)
      if (formData.avatar) {
        payload.avatarUrl = formData.avatar.avatarUrl;
        payload.avatarConfig = formData.avatar.avatarConfig;
      }

      const response = await apiClient.post<CreateAgentResponse>(
        API_ENDPOINTS.AGENT.CREATE,
        payload
      );
      const data = response.data;

      console.log('✅ [Agent Thunk] Agent created successfully', {
        agentId: data.agent?.agentId,
        name: data.agent?.name,
        message: data.message,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Agent Thunk] Failed to create agent', {
        endpoint: API_ENDPOINTS.AGENT.CREATE,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while creating agent');
    }
  }
);

/**
 * Fetch agent details by agentId
 */
export const fetchAgentDetail = createAsyncThunk<
  AgentDetailResponse,
  string, // agentId
  { rejectValue: string }
>(
  'agent/fetchAgentDetail',
  async (agentId: string, { rejectWithValue }) => {
    console.log('👤 [Agent Thunk] Fetching agent detail...', {
      endpoint: API_ENDPOINTS.AGENT.GET_AGENT(agentId),
      agentId,
      timestamp: new Date().toISOString(),
    });

    try {
      const response = await apiClient.get<AgentDetailResponse>(
        API_ENDPOINTS.AGENT.GET_AGENT(agentId)
      );
      const data = response.data;

      console.log('✅ [Agent Thunk] Agent detail fetched successfully', {
        agentId: data.agent?.agentId,
        name: data.agent?.name,
        status: data.agent?.status,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Agent Thunk] Failed to fetch agent detail', {
        endpoint: API_ENDPOINTS.AGENT.GET_AGENT(agentId),
        agentId,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while fetching agent detail');
    }
  }
);

/**
 * Update agent avatar
 * Sends avatar data to PUT /agent/{agentId} endpoint
 */
export const updateAgentAvatar = createAsyncThunk<
  AgentDetailResponse,
  { agentId: string; avatar: AvatarData },
  { rejectValue: string }
>(
  'agent/updateAgentAvatar',
  async ({ agentId, avatar }, { rejectWithValue }) => {
    console.log('👤 [Agent Thunk] Updating agent avatar...', {
      endpoint: API_ENDPOINTS.AGENT.GET_AGENT(agentId),
      agentId,
      timestamp: new Date().toISOString(),
    });

    try {
      // Send avatar data directly to PUT /agent/{agentId}
      // The payload matches the backend API structure: { avatarUrl, avatarConfig, ... }
      // Note: This is a PUT request, not PATCH
      const response = await apiClient.put<AgentDetailResponse>(
        API_ENDPOINTS.AGENT.GET_AGENT(agentId),
        avatar
      );
      const data = response.data;

      console.log('✅ [Agent Thunk] Agent avatar updated successfully', {
        agentId: data.agent?.agentId,
        hasAvatar: !!data.agent?.avatar,
        timestamp: new Date().toISOString(),
      });

      return data;
    } catch (error) {
      console.error('❌ [Agent Thunk] Failed to update agent avatar', {
        endpoint: API_ENDPOINTS.AGENT.GET_AGENT(agentId),
        agentId,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      });

      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unexpected error occurred while updating agent avatar');
    }
  }
);
