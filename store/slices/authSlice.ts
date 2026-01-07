import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { registerUser, registerUserMock, loginUser, loginUserMock } from '../thunks/authThunks';
import { storage } from '@/utils/storage';

export interface RegisterFormData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  displayName: string;
}

export interface LoginFormData {
  email: string;
  password: string;
}

export interface User {
  userId: string;
  firstName: string;
  lastName: string | null;
  displayName: string;
  email: string;
  agentId: string;
  created_utc: string;
  updated_utc: string;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  registrationSuccess: boolean;
}

const initialState: AuthState = {
  user: null,
  token: null,
  refreshToken: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
  registrationSuccess: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearRegistrationSuccess: (state) => {
      state.registrationSuccess = false;
    },
    logout: (state) => {
      state.user = null;
      state.token = null;
      state.refreshToken = null;
      state.isAuthenticated = false;
      state.error = null;
      // Note: Storage clearing is handled in the logout handler
      // to check remember me preference before clearing
    },
    setToken: (state, action: PayloadAction<string>) => {
      state.token = action.payload;
      // Persist token
      storage.saveToken(action.payload);
    },
    setRefreshToken: (state, action: PayloadAction<string | null>) => {
      state.refreshToken = action.payload;
      if (action.payload) {
        storage.saveRefreshToken(action.payload);
      }
    },
    setUser: (state, action: PayloadAction<User>) => {
      state.user = action.payload;
      state.isAuthenticated = true;
      // Persist user
      storage.saveUser(action.payload);
    },
    restoreSession: (state, action: PayloadAction<{ user: User; token: string; refreshToken?: string | null }>) => {
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.refreshToken = action.payload.refreshToken ?? null;
      state.isAuthenticated = true;
    },
  },
  extraReducers: (builder) => {
    builder
      // Register user (real API)
      .addCase(registerUser.pending, (state) => {
        console.log('⏳ [Auth Slice] Register pending...');
        state.isLoading = true;
        state.error = null;
        state.registrationSuccess = false;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        console.log('✅ [Auth Slice] Register fulfilled', {
          userId: action.payload.user?.userId,
          email: action.payload.user?.email,
          displayName: action.payload.user?.displayName,
          hasToken: !!action.payload.token,
          message: action.payload.message,
        });
        state.isLoading = false;
        state.registrationSuccess = true;
        state.user = action.payload.user;
        // Store token from API response
        state.token = action.payload.token;
        state.refreshToken = action.payload.refreshToken ?? null;
        state.isAuthenticated = true;
        state.error = null;
        // Persist to storage
        storage.saveToken(action.payload.token);
        if (action.payload.refreshToken) {
          storage.saveRefreshToken(action.payload.refreshToken);
        }
        storage.saveUser(action.payload.user);
      })
      .addCase(registerUser.rejected, (state, action) => {
        console.error('❌ [Auth Slice] Register rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.registrationSuccess = false;
        state.error = action.payload as string;
      })
      // Register user (mock - for development)
      .addCase(registerUserMock.pending, (state) => {
        console.log('⏳ [Auth Slice] Register Mock pending...');
        state.isLoading = true;
        state.error = null;
        state.registrationSuccess = false;
      })
      .addCase(registerUserMock.fulfilled, (state, action) => {
        console.log('✅ [Auth Slice] Register Mock fulfilled', {
          userId: action.payload.user?.userId,
          email: action.payload.user?.email,
          displayName: action.payload.user?.displayName,
          hasToken: !!action.payload.token,
        });
        state.isLoading = false;
        state.registrationSuccess = true;
        state.user = action.payload.user;
        // Mock token for development
        state.token = action.payload.token;
        state.isAuthenticated = true;
        state.error = null;
      })
      .addCase(registerUserMock.rejected, (state, action) => {
        console.error('❌ [Auth Slice] Register Mock rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.registrationSuccess = false;
        state.error = action.payload as string;
      })
      // Login user (real API)
      .addCase(loginUser.pending, (state) => {
        console.log('⏳ [Auth Slice] Login pending...');
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        console.log('✅ [Auth Slice] Login fulfilled', {
          userId: action.payload.user?.userId,
          email: action.payload.user?.email,
          displayName: action.payload.user?.displayName,
          hasToken: !!action.payload.token,
          message: action.payload.message,
        });
        state.isLoading = false;
        state.user = action.payload.user;
        // Store token from API response
        state.token = action.payload.token;
        state.refreshToken = action.payload.refreshToken ?? null;
        state.isAuthenticated = true;
        state.error = null;
        // Persist to storage
        storage.saveToken(action.payload.token);
        if (action.payload.refreshToken) {
          storage.saveRefreshToken(action.payload.refreshToken);
        }
        storage.saveUser(action.payload.user);
      })
      .addCase(loginUser.rejected, (state, action) => {
        console.error('❌ [Auth Slice] Login rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Login user (mock - for development)
      .addCase(loginUserMock.pending, (state) => {
        console.log('⏳ [Auth Slice] Login Mock pending...');
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loginUserMock.fulfilled, (state, action) => {
        console.log('✅ [Auth Slice] Login Mock fulfilled', {
          userId: action.payload.user?.userId,
          email: action.payload.user?.email,
          displayName: action.payload.user?.displayName,
          hasToken: !!action.payload.token,
        });
        state.isLoading = false;
        state.user = action.payload.user;
        // Mock token for development
        state.token = action.payload.token;
        state.isAuthenticated = true;
        state.error = null;
      })
      .addCase(loginUserMock.rejected, (state, action) => {
        console.error('❌ [Auth Slice] Login Mock rejected', {
          error: action.payload,
        });
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError, clearRegistrationSuccess, logout, setToken, setRefreshToken, setUser, restoreSession } = authSlice.actions;
export default authSlice.reducer;
