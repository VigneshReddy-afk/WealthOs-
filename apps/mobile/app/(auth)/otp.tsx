import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Notifications from 'expo-notifications';
import { api, getApiError } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { OtpInput } from '@/components/ui/OtpInput';
import { Button } from '@/components/ui/Button';
import { C } from '@/constants/colors';
import type { User } from '@/stores/authStore';

const OTP_RESEND_SECONDS = 30;

function maskPhone(phone: string): string {
  if (phone.length < 6) return `+91 ${phone}`;
  return `+91 ${phone.slice(0, 2)}***${phone.slice(-4)}`;
}

async function tryEnableBiometric(): Promise<void> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    if (hasHardware && isEnrolled) {
      await LocalAuthentication.authenticateAsync({
        promptMessage: 'Enable biometric login for WealthOS',
        fallbackLabel: 'Skip',
      });
    }
  } catch {
    // non-critical — skip silently
  }
}

async function registerPushToken(): Promise<void> {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') return;
    const token = (await Notifications.getExpoPushTokenAsync()).data;
    await api.post('/notifications/push-token', { token, platform: Platform.OS });
  } catch {
    // non-critical
  }
}

export default function OtpScreen() {
  const router = useRouter();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const { setTokens, setUser, setHasProfile } = useAuthStore();

  const [countdown, setCountdown] = useState(OTP_RESEND_SECONDS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (countdown <= 0) return;
    const id = setInterval(() => setCountdown((c) => c - 1), 1000);
    return () => clearInterval(id);
  }, [countdown]);

  const handleComplete = async (otp: string) => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/verify-otp', {
        phone: `+91${phone}`,
        otp,
      });
      const payload = data.data;

      setTokens(payload.access_token, payload.refresh_token);
      setUser(payload.user as User);
      setHasProfile(!payload.is_new_user);

      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await tryEnableBiometric();
      await registerPushToken();

      if (payload.is_new_user) {
        router.replace('/(onboarding)/step-1');
      } else {
        router.replace('/(tabs)/');
      }
    } catch (e) {
      setError(getApiError(e));
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0) return;
    try {
      await api.post('/auth/send-otp', { phone: `+91${phone}` });
      setCountdown(OTP_RESEND_SECONDS);
      setError('');
    } catch (e) {
      setError(getApiError(e));
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <View style={styles.content}>
          <Text style={styles.title}>Verify your number</Text>
          <Text style={styles.subtitle}>
            OTP sent to{' '}
            <Text style={styles.phone}>{maskPhone(phone ?? '')}</Text>
          </Text>

          <View style={styles.otpContainer}>
            <OtpInput onComplete={(otp) => void handleComplete(otp)} disabled={loading} />
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {loading && (
            <Button title="Verifying..." loading style={styles.verifyBtn} />
          )}

          <View style={styles.resendRow}>
            <Text style={styles.resendLabel}>Didn't receive it? </Text>
            <TouchableOpacity onPress={() => void handleResend()} disabled={countdown > 0}>
              <Text style={[styles.resendBtn, countdown > 0 && styles.resendDisabled]}>
                {countdown > 0 ? `Resend in ${countdown}s` : 'Resend OTP'}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity onPress={() => router.back()} style={styles.changeLink}>
            <Text style={styles.changeLinkText}>Change number</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.bg },
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 40,
  },
  backBtn: { marginBottom: 40 },
  backText: { color: C.slate400, fontSize: 15 },
  content: { flex: 1 },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: C.white,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 15,
    color: C.slate400,
    marginBottom: 40,
  },
  phone: {
    color: C.slate100,
    fontWeight: '500',
  },
  otpContainer: { marginBottom: 24 },
  error: {
    color: C.red,
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 16,
  },
  verifyBtn: { marginBottom: 24 },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 24,
  },
  resendLabel: { color: C.slate400, fontSize: 14 },
  resendBtn: { color: C.indigo, fontSize: 14, fontWeight: '600' },
  resendDisabled: { color: C.slate500 },
  changeLink: { alignItems: 'center', marginTop: 20 },
  changeLinkText: { color: C.slate500, fontSize: 13 },
});
