import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import { CONSENTS } from "@moy-gorod/shared";
import { ApiError, CHANNEL, post, setToken } from "@/lib/api";
import { useApp } from "@/lib/state";
import { useTheme } from "@/lib/theme";

WebBrowser.maybeCompleteAuthSession();
const VK = { authorizationEndpoint: "https://id.vk.com/authorize", tokenEndpoint: "https://id.vk.com/oauth2/auth" };

/** Вход: телефон или почта с кодом, либо VK ID. Новому пользователю — отдельное согласие на ПДн. */
export default function Login() {
  const t = useTheme();
  const app = useApp();
  const router = useRouter();
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [target, setTarget] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [needPd, setNeedPd] = useState(false);
  const [pd, setPd] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vkPending, setVkPending] = useState<null | { code: string; verifier: string; vkDeviceId: string }>(null);

  const done = async (token: string) => { await setToken(token); router.back(); };
  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.status === 412) setNeedPd(true);
    else setErr(e instanceof ApiError ? e.message : "Ошибка, попробуйте ещё раз");
  };

  async function send() {
    setErr(null); setBusy(true);
    try { setSent((await post<{ target: string }>("/auth/code", { target })).target); } catch (e) { fail(e); }
    setBusy(false);
  }

  async function verify() {
    setErr(null); setBusy(true);
    try {
      if (vkPending) {
        const r = await post<{ token: string }>("/auth/vk", { code: vkPending.code, codeVerifier: vkPending.verifier, vkDeviceId: vkPending.vkDeviceId, channel: CHANNEL, pdConsent: pd, deviceId: app.deviceId ?? undefined });
        return done(r.token);
      }
      const r = await post<{ token: string }>("/auth/verify", { target: sent, code, channel: CHANNEL, pdConsent: pd, deviceId: app.deviceId ?? undefined });
      await done(r.token);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  async function vk() {
    setErr(null);
    const req = new AuthSession.AuthRequest({
      clientId: process.env.EXPO_PUBLIC_VKID_CLIENT_ID ?? "",
      redirectUri: AuthSession.makeRedirectUri({ scheme: "moygorod", path: "auth/vk" }),
      scopes: ["phone", "email"],
      usePKCE: true,
    });
    const res = await req.promptAsync(VK);
    if (res.type !== "success" || !req.codeVerifier) return;
    const p = { code: res.params.code, verifier: req.codeVerifier, vkDeviceId: res.params.device_id };
    setVkPending(p);
    try {
      const r = await post<{ token: string }>("/auth/vk", { code: p.code, codeVerifier: p.verifier, vkDeviceId: p.vkDeviceId, channel: CHANNEL, pdConsent: false, deviceId: app.deviceId ?? undefined });
      await done(r.token);
    } catch (e) { fail(e); }
  }

  const Btn = ({ title, onPress, primary, disabled }: { title: string; onPress: () => void; primary?: boolean; disabled?: boolean }) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={[s.btn, primary ? { backgroundColor: t.redbg } : { borderWidth: 1, borderColor: t.line }, disabled && { opacity: 0.5 }]}>
      <Text style={{ color: primary ? "#fff" : t.ink, fontSize: 17, fontWeight: "600" }}>{title}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ padding: 20, gap: 12 }}>
        <Text style={{ fontSize: 26, fontWeight: "800", color: t.ink }}>Вход и регистрация</Text>
        {!sent && !vkPending ? (
          <>
            <View style={[s.seg, { backgroundColor: t.soft }]}>
              {(["phone", "email"] as const).map((m) => (
                <Pressable key={m} onPress={() => { setMode(m); setTarget(""); }} style={[s.segBtn, mode === m && { backgroundColor: t.bg }]} accessibilityState={{ selected: mode === m }}>
                  <Text style={{ color: t.ink, fontWeight: mode === m ? "700" : "400" }}>{m === "phone" ? "Телефон" : "Почта"}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={target} onChangeText={setTarget} placeholder={mode === "phone" ? "+7 900 000-00-00" : "name@mail.ru"} placeholderTextColor={t.mut}
              keyboardType={mode === "phone" ? "phone-pad" : "email-address"} autoCapitalize="none" autoComplete={mode === "phone" ? "tel" : "email"}
              style={[s.input, { borderColor: t.line, color: t.ink }]} />
            <Btn title="Получить код" primary onPress={send} disabled={busy || target.length < 5} />
            <Pressable onPress={vk} style={[s.btn, { backgroundColor: "#0077ff" }]} accessibilityRole="button">
              <Text style={{ color: "#fff", fontSize: 17, fontWeight: "600" }}>Войти с VK ID</Text>
            </Pressable>
          </>
        ) : (
          <>
            {sent && !vkPending && (
              <>
                <Text style={{ color: t.mut }}>Код отправлен на {sent}</Text>
                <TextInput value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={4} autoComplete="one-time-code"
                  style={[s.input, { borderColor: t.line, color: t.ink, fontSize: 24, letterSpacing: 8 }]} accessibilityLabel="Код" />
              </>
            )}
            {needPd && (
              <Pressable onPress={() => setPd(!pd)} style={{ flexDirection: "row", gap: 10 }} accessibilityRole="checkbox" accessibilityState={{ checked: pd }}>
                <View style={[s.box, { borderColor: pd ? t.redbg : t.mut, backgroundColor: pd ? t.redbg : "transparent" }]}>{pd && <Text style={{ color: "#fff" }}>✓</Text>}</View>
                <Text style={{ color: t.ink, flex: 1 }}>{CONSENTS.personal_data.prompt}</Text>
              </Pressable>
            )}
            <Btn title="Войти" primary onPress={verify} disabled={busy || (!vkPending && code.length !== 4) || (needPd && !pd)} />
          </>
        )}
        {err && <Text style={{ color: t.red }}>{err}</Text>}
        <Text style={{ color: t.mut, fontSize: 13 }}>Входя, вы принимаете пользовательское соглашение. Согласие на обработку персональных данных даётся отдельно.</Text>
        <Btn title="Закрыть" onPress={() => router.back()} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  seg: { flexDirection: "row", borderRadius: 12, padding: 4 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 50, fontSize: 16 },
  btn: { minHeight: 50, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
