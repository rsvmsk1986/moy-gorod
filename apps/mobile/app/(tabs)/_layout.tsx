import { Pressable, Text, View } from "react-native";
import { Tabs, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "@/lib/state";
import { useTheme } from "@/lib/theme";

function CityHeader() {
  const app = useApp();
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: t.redbg, paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: 12 }}>
      <Text style={{ color: "#fff", opacity: 0.85, fontSize: 13 }}>Вы в городе</Text>
      <Pressable onPress={() => router.push("/city")} accessibilityRole="button" accessibilityLabel={`Город ${app.cityName}, сменить`}>
        <Text style={{ color: "#fff", fontSize: 26, fontWeight: "800" }}>{app.cityName} ▾</Text>
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const t = useTheme();
  const icon = (ch: string) => ({ color }: { color: string }) => <Text style={{ color, fontSize: 18 }}>{ch}</Text>;
  return (
    <Tabs
      screenOptions={{
        header: () => <CityHeader />,
        tabBarActiveTintColor: t.red,
        tabBarInactiveTintColor: t.mut,
        tabBarStyle: { backgroundColor: t.bg, borderTopColor: t.line },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Лента", tabBarIcon: icon("☰") }} />
      <Tabs.Screen name="events" options={{ title: "Афиша", tabBarIcon: icon("▦") }} />
      <Tabs.Screen name="phones" options={{ title: "Телефоны", tabBarIcon: icon("☎") }} />
      <Tabs.Screen name="profile" options={{ title: "Профиль", tabBarIcon: icon("◉") }} />
    </Tabs>
  );
}
