import { useState, useEffect } from 'react';
import {
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import { Link, useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as LocalAuthentication from 'expo-local-authentication';
import Checkbox from 'expo-checkbox';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { loginUser } from '@/store/thunks/authThunks';
import { clearError, restoreSession } from '@/store/slices/authSlice';
import type { LoginFormData } from '@/store/slices/authSlice';
import { storage } from '@/utils/storage';

interface FormErrors {
  email?: string;
  password?: string;
}

export default function LoginScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { isLoading, error, isAuthenticated, user } = useAppSelector(
    (state) => state.auth
  );

  const [formData, setFormData] = useState<LoginFormData>({
    email: '',
    password: '',
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricType, setBiometricType] = useState<string>('');

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor(
    { light: '#E0E0E0', dark: '#333' },
    'icon'
  );
  const placeholderColor = useThemeColor({ light: '#999', dark: '#666' }, 'icon');
  const tintColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  const linkColor = useThemeColor({ light: '#0a7ea4', dark: '#0a7ea4' }, 'tint');
  const iconColor = useThemeColor({ light: '#666', dark: '#999' }, 'icon');

  // Check for saved email and biometric availability
  useEffect(() => {
    const checkBiometric = async () => {
      const compatible = await LocalAuthentication.hasHardwareAsync();
      if (compatible) {
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        if (enrolled) {
          const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
          setBiometricAvailable(true);
          if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
            setBiometricType('Face ID');
          } else if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
            setBiometricType('Fingerprint');
          } else {
            setBiometricType('Biometric');
          }
        }
      }
    };

    const loadSavedEmail = async () => {
      const savedEmail = await storage.getSavedEmail();
      const remember = await storage.getRememberMe();
      if (savedEmail && remember) {
        setFormData((prev) => ({ ...prev, email: savedEmail }));
        setRememberMe(true);
      }
    };

    checkBiometric();
    loadSavedEmail();
  }, []);

  // Clear Redux error when component mounts or when user starts typing
  useEffect(() => {
    if (error) {
      dispatch(clearError());
    }
  }, [error, dispatch]);

  // Navigate to dashboard when login succeeds
  useEffect(() => {
    if (isAuthenticated && user) {
      // Navigate to dashboard after successful login
      router.replace('/dashboard/(tabs)/profile');
    }
  }, [isAuthenticated, user, router]);

  // Email validation
  const validateEmail = (email: string): string | undefined => {
    if (!email.trim()) {
      return 'Email is required';
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return 'Please enter a valid email address';
    }
    return undefined;
  };

  // Password validation
  const validatePassword = (password: string): string | undefined => {
    if (!password) {
      return 'Password is required';
    }
    return undefined;
  };

  // Validate single field
  const validateField = (name: keyof LoginFormData, value: string): string | undefined => {
    switch (name) {
      case 'email':
        return validateEmail(value);
      case 'password':
        return validatePassword(value);
      default:
        return undefined;
    }
  };

  // Handle input change
  const handleChange = (name: keyof LoginFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }));

    // Clear local error when user starts typing
    if (errors[name]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }

    // Clear Redux error
    if (error) {
      dispatch(clearError());
    }
  };

  // Handle blur (field loses focus)
  const handleBlur = (name: keyof LoginFormData) => {
    setTouched((prev) => ({ ...prev, [name]: true }));
    const error = validateField(name, formData[name]);
    if (error) {
      setErrors((prev) => ({ ...prev, [name]: error }));
    }
  };

  // Validate all fields
  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};
    let isValid = true;

    Object.keys(formData).forEach((key) => {
      const fieldName = key as keyof LoginFormData;
      const error = validateField(fieldName, formData[fieldName]);
      if (error) {
        newErrors[fieldName] = error;
        isValid = false;
      }
    });

    setErrors(newErrors);
    setTouched({
      email: true,
      password: true,
    });
    return isValid;
  };

  // Handle form submission
  const handleSubmit = async () => {
    if (validateForm()) {
      // Save remember me preference and email
      await storage.saveRememberMe(rememberMe);
      if (rememberMe) {
        await storage.saveEmail(formData.email);
      } else {
        await storage.saveEmail('');
      }
      
      // Dispatch the login thunk
      await dispatch(loginUser(formData));
    }
  };

  const handleBiometricLogin = async () => {
    try {
      // Check if we have saved credentials first
      const [token, user] = await Promise.all([
        storage.getToken(),
        storage.getUser(),
      ]);

      if (!token || !user) {
        Alert.alert(
          'No Saved Session',
          'Please login with email and password first to enable biometric login'
        );
        return;
      }

      // Authenticate with biometric
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: `Authenticate with ${biometricType} to login`,
        cancelLabel: 'Cancel',
        fallbackLabel: 'Use Password',
      });

      if (result.success) {
        // Restore session from stored credentials
        dispatch(restoreSession({ user, token }));
        console.log('✅ [Biometric Login] Session restored successfully');
        // Navigation will happen automatically via useEffect when isAuthenticated becomes true
      }
    } catch (error) {
      console.error('❌ [Biometric Login] Error:', error);
      Alert.alert('Error', 'Biometric authentication failed. Please try again.');
    }
  };

  // Render input field
  const renderInput = (
    name: keyof LoginFormData,
    placeholder: string,
    secureTextEntry?: boolean
  ) => {
    const hasError = touched[name] && errors[name];
    const isPassword = name === 'password';

    return (
      <ThemedView style={styles.inputContainer}>
        <ThemedView style={styles.inputWrapper}>
          <TextInput
            style={[
              styles.input,
              {
                color: textColor,
                borderColor: hasError ? '#FF3B30' : borderColor,
                backgroundColor: backgroundColor,
                paddingRight: isPassword ? 50 : 16,
              },
            ]}
            placeholder={placeholder}
            placeholderTextColor={placeholderColor}
            value={formData[name]}
            onChangeText={(value) => handleChange(name, value)}
            onBlur={() => handleBlur(name)}
            secureTextEntry={isPassword ? !showPassword : secureTextEntry}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType={name === 'email' ? 'email-address' : 'default'}
            editable={!isLoading}
          />
          {isPassword && (
            <TouchableOpacity
              style={styles.eyeIcon}
              onPress={() => setShowPassword(!showPassword)}
              activeOpacity={0.7}>
              <MaterialIcons
                name={showPassword ? 'visibility' : 'visibility-off'}
                size={24}
                color={iconColor}
              />
            </TouchableOpacity>
          )}
        </ThemedView>
        {hasError && (
          <ThemedText style={styles.errorText}>{errors[name]}</ThemedText>
        )}
      </ThemedView>
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <ThemedView style={styles.logoContainer}>
          <Image
            source={require('@/assets/images/icon.png')}
            style={styles.logo}
            contentFit="contain"
          />
        </ThemedView>

        <ThemedView style={styles.formContainer}>
          <ThemedText type="title" style={styles.title}>
            Welcome Back
          </ThemedText>
          <ThemedText style={styles.subtitle}>
            Sign in to continue
          </ThemedText>

          {error && (
            <ThemedView style={styles.apiErrorContainer}>
              <ThemedText style={styles.apiErrorText}>{error}</ThemedText>
            </ThemedView>
          )}

          {renderInput('email', 'Email')}
          {renderInput('password', 'Password', true)}

          {/* Remember Me Checkbox */}
          <ThemedView style={styles.checkboxContainer}>
            <Checkbox
              value={rememberMe}
              onValueChange={setRememberMe}
              color={rememberMe ? tintColor : borderColor}
            />
            <ThemedText style={styles.checkboxLabel}>
              Remember me
            </ThemedText>
          </ThemedView>

          {/* Biometric Login Button */}
          {biometricAvailable && (
            <TouchableOpacity
              style={[styles.biometricButton, { borderColor }]}
              onPress={handleBiometricLogin}
              activeOpacity={0.7}>
              <MaterialIcons
                name={biometricType === 'Face ID' ? 'face' : 'fingerprint'}
                size={24}
                color={tintColor}
              />
              <ThemedText style={[styles.biometricButtonText, { color: tintColor }]}>
                Login with {biometricType}
              </ThemedText>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[
              styles.submitButton,
              {
                backgroundColor: tintColor,
                opacity: isLoading || Object.keys(errors).length > 0 ? 0.6 : 1,
              },
            ]}
            onPress={handleSubmit}
            activeOpacity={0.8}
            disabled={isLoading}>
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <ThemedText style={styles.submitButtonText}>Login</ThemedText>
            )}
          </TouchableOpacity>

          <ThemedView style={styles.linkContainer}>
            <ThemedText style={styles.linkText}>Don't have an account? </ThemedText>
            <Link href="/Authorizations/register" asChild>
              <TouchableOpacity>
                <ThemedText style={[styles.link, { color: linkColor }]}>
                  Sign Up
                </ThemedText>
              </TouchableOpacity>
            </Link>
          </ThemedView>
        </ThemedView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 40,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: {
    width: 120,
    height: 120,
  },
  formContainer: {
    width: '100%',
  },
  title: {
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    textAlign: 'center',
    marginBottom: 32,
    fontSize: 16,
    opacity: 0.7,
  },
  apiErrorContainer: {
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#FF3B30',
  },
  apiErrorText: {
    color: '#FF3B30',
    fontSize: 14,
    textAlign: 'center',
  },
  inputContainer: {
    marginBottom: 20,
  },
  inputWrapper: {
    position: 'relative',
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  eyeIcon: {
    position: 'absolute',
    right: 12,
    top: 13,
    padding: 4,
  },
  errorText: {
    color: '#FF3B30',
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  checkboxLabel: {
    marginLeft: 8,
    fontSize: 14,
  },
  biometricButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderWidth: 1,
    borderRadius: 8,
    marginBottom: 12,
    gap: 8,
  },
  biometricButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  submitButton: {
    height: 50,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  linkContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  linkText: {
    fontSize: 14,
  },
  link: {
    fontSize: 14,
    fontWeight: '600',
  },
});
