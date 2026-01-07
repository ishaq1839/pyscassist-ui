// Check auth state and redirect accordingly
import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store/store';
import { restoreAuthSession } from '@/utils/authPersistence';

export default function Index() {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [isRestoring, setIsRestoring] = useState(true);

  useEffect(() => {
    const init = async () => {
      await restoreAuthSession();
      setIsRestoring(false);
    };
    init();
  }, []);

  if (isRestoring) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (isAuthenticated) {
    return <Redirect href="/dashboard/(tabs)/profile" />;
  }

  return <Redirect href="/Authorizations/login" />;
}
