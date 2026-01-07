import { store } from '@/store/store';
import { restoreSession } from '@/store/slices/authSlice';
import { storage } from './storage';

/**
 * Restore authentication session from storage
 */
export const restoreAuthSession = async (): Promise<boolean> => {
  try {
    const [token, refreshToken, user] = await Promise.all([
      storage.getToken(),
      storage.getRefreshToken(),
      storage.getUser(),
    ]);

    if (token && user) {
      store.dispatch(restoreSession({ user, token, refreshToken }));
      console.log('✅ [Auth Persistence] Session restored');
      return true;
    }
    return false;
  } catch (error) {
    console.error('❌ [Auth Persistence] Error restoring session:', error);
    return false;
  }
};
