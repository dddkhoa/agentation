import { StatusBar } from "expo-status-bar";
import { useMemo, useState } from "react";
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { AgentationNativeProvider, AgentationTarget } from "agentation-native";
import { exampleAgentationConfig } from "./src/config";

function ScreenSwitch({
  current,
  onChange,
}: {
  current: "auth" | "settings";
  onChange(next: "auth" | "settings"): void;
}) {
  return (
    <View style={styles.segment}>
      {(["auth", "settings"] as const).map((item) => (
        <Pressable
          key={item}
          accessibilityRole="button"
          style={[styles.segmentButton, current === item ? styles.segmentButtonActive : null]}
          onPress={() => onChange(item)}
        >
          <Text style={[styles.segmentText, current === item ? styles.segmentTextActive : null]}>
            {item === "auth" ? "Auth" : "Settings"}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function AuthScreen() {
  return (
    <View style={styles.screenStack}>
      <View style={styles.heroCard}>
        <Text style={styles.kicker}>Agentation Native</Text>
        <Text style={styles.title}>Annotate React Native screens from inside the running app.</Text>
        <Text style={styles.subtitle}>
          This screen is intentionally stable so the bridge can resolve a real touch target on Simulator.
        </Text>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.cardTitle}>Welcome back</Text>
        <AgentationTarget agentationId="auth.email-field" label="Email field">
          <View>
            <Text style={styles.fieldLabel}>Email</Text>
            <TextInput
              testID="auth.email"
              nativeID="auth.email"
              accessibilityLabel="Email"
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="name@example.com"
              style={styles.input}
            />
          </View>
        </AgentationTarget>

        <AgentationTarget agentationId="auth.password-field" label="Password field">
          <View>
            <Text style={styles.fieldLabel}>Password</Text>
            <TextInput
              testID="auth.password"
              nativeID="auth.password"
              accessibilityLabel="Password"
              secureTextEntry
              placeholder="••••••••"
              style={styles.input}
            />
          </View>
        </AgentationTarget>

        <AgentationTarget agentationId="auth.sign-in" label="Sign In button">
          <Pressable
            testID="auth.sign-in"
            nativeID="auth.sign-in"
            accessibilityLabel="Sign In"
            accessibilityRole="button"
            style={styles.primaryCta}
          >
            <Text style={styles.primaryCtaText}>Sign In</Text>
          </Pressable>
        </AgentationTarget>

        <AgentationTarget agentationId="auth.forgot-password" label="Forgot Password button">
          <Pressable
            testID="auth.forgot-password"
            nativeID="auth.forgot-password"
            accessibilityLabel="Forgot Password"
            accessibilityRole="button"
            style={styles.secondaryCta}
          >
            <Text style={styles.secondaryCtaText}>Forgot Password</Text>
          </Pressable>
        </AgentationTarget>
      </View>
    </View>
  );
}

function SettingsRow({
  title,
  description,
  value,
}: {
  title: string;
  description: string;
  value: boolean;
}) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingCopy}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingDescription}>{description}</Text>
      </View>
      <Switch accessibilityRole="switch" value={value} onValueChange={() => undefined} />
    </View>
  );
}

function SettingsScreen() {
  return (
    <View style={styles.screenStack}>
      <View style={styles.settingsHeader}>
        <Text style={styles.kicker}>Instrumentation Demo</Text>
        <Text style={styles.title}>Duplicate labels still receive stable Agentation IDs.</Text>
      </View>

      <View style={styles.formCard}>
        <AgentationTarget agentationId="settings.notifications.toggle" label="Notifications toggle">
          <SettingsRow title="Notifications" description="Surface release alerts and review requests." value />
        </AgentationTarget>
        <AgentationTarget agentationId="settings.analytics.toggle" label="Analytics toggle">
          <SettingsRow
            title="Analytics"
            description="Share usage patterns to improve annotations."
            value={false}
          />
        </AgentationTarget>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.cardTitle}>Duplicate label example</Text>
        <Text style={styles.subtitle}>
          Both buttons say “Save”, but they register different `agentationId` values through the SDK.
        </Text>

        <AgentationTarget agentationId="settings.profile.save" label="Profile save button">
          <Pressable accessibilityLabel="Save" accessibilityRole="button" style={styles.secondaryCta}>
            <Text style={styles.secondaryCtaText}>Save</Text>
          </Pressable>
        </AgentationTarget>

        <AgentationTarget agentationId="settings.preferences.save" label="Preferences save button">
          <Pressable accessibilityLabel="Save" accessibilityRole="button" style={styles.primaryCta}>
            <Text style={styles.primaryCtaText}>Save</Text>
          </Pressable>
        </AgentationTarget>
      </View>
    </View>
  );
}

export default function App() {
  const [screen, setScreen] = useState<"auth" | "settings">("auth");
  const config = useMemo(() => exampleAgentationConfig, []);

  return (
    <AgentationNativeProvider {...config}>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={styles.container}>
          <ScreenSwitch current={screen} onChange={setScreen} />
          {screen === "auth" ? <AuthScreen /> : <SettingsScreen />}
        </ScrollView>
      </SafeAreaView>
    </AgentationNativeProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f3f7fd",
  },
  container: {
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 120,
    gap: 18,
  },
  segment: {
    flexDirection: "row",
    borderRadius: 18,
    backgroundColor: "#dce8f7",
    padding: 4,
  },
  segmentButton: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 10,
  },
  segmentButtonActive: {
    backgroundColor: "#0c2347",
  },
  segmentText: {
    color: "#38547f",
    textAlign: "center",
    fontSize: 14,
    fontWeight: "600",
  },
  segmentTextActive: {
    color: "#f4f7fb",
  },
  screenStack: {
    gap: 18,
  },
  heroCard: {
    borderRadius: 28,
    backgroundColor: "#d9e9fb",
    padding: 22,
    gap: 10,
  },
  settingsHeader: {
    borderRadius: 28,
    backgroundColor: "#d9e9fb",
    padding: 22,
    gap: 10,
  },
  kicker: {
    color: "#5f7cab",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    color: "#10213e",
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
  },
  subtitle: {
    color: "#5f7cab",
    fontSize: 14,
    lineHeight: 20,
  },
  formCard: {
    borderRadius: 28,
    backgroundColor: "#ffffff",
    padding: 20,
    gap: 14,
  },
  cardTitle: {
    color: "#10213e",
    fontSize: 18,
    fontWeight: "700",
  },
  fieldLabel: {
    marginBottom: 8,
    color: "#38547f",
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    borderRadius: 16,
    backgroundColor: "#edf3fb",
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: "#10213e",
    fontSize: 15,
  },
  primaryCta: {
    borderRadius: 18,
    backgroundColor: "#0c2347",
    paddingVertical: 16,
  },
  primaryCtaText: {
    color: "#f4f7fb",
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  secondaryCta: {
    borderRadius: 18,
    backgroundColor: "#dce8f7",
    paddingVertical: 16,
  },
  secondaryCtaText: {
    color: "#27446f",
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    paddingVertical: 8,
  },
  settingCopy: {
    flex: 1,
    gap: 4,
  },
  settingTitle: {
    color: "#10213e",
    fontSize: 16,
    fontWeight: "600",
  },
  settingDescription: {
    color: "#5f7cab",
    fontSize: 13,
    lineHeight: 18,
  },
});
