import { Stack } from 'expo-router';

export default function DashboardLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="chat/[chatId]" options={{ headerShown: false }} />
      <Stack.Screen name="chat/new" options={{ headerShown: false }} />
      <Stack.Screen name="agent/[agentId]" options={{ headerShown: false }} />
      <Stack.Screen name="group-chat/[groupChatId]" options={{ headerShown: false }} />
    </Stack>
  );
}
