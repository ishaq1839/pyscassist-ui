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
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { registerUser } from '@/store/thunks/authThunks';
import { clearError, clearRegistrationSuccess } from '@/store/slices/authSlice';
import type { RegisterFormData } from '@/store/slices/authSlice';

interface FormErrors {
  email?: string;
  password?: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
}

export default function RegisterScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { isLoading, error, registrationSuccess, user, isAuthenticated } = useAppSelector(
    (state) => state.auth
  );

  const [formData, setFormData] = useState<RegisterFormData>({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    displayName: '',
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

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

  // Clear Redux error when component mounts or when user starts typing
  useEffect(() => {
    if (error) {
      dispatch(clearError());
    }
  }, [error, dispatch]);

  // Navigate to dashboard when registration succeeds
  useEffect(() => {
    if (isAuthenticated && user) {
      // Navigate to dashboard after successful registration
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
    if (password.length < 8) {
      return 'Password must be at least 8 characters';
    }
    if (!/(?=.*[a-z])/.test(password)) {
      return 'Password must contain at least one lowercase letter';
    }
    if (!/(?=.*[A-Z])/.test(password)) {
      return 'Password must contain at least one uppercase letter';
    }
    if (!/(?=.*\d)/.test(password)) {
      return 'Password must contain at least one number';
    }
    if (!/(?=.*[!@#$%^&*(),.?":{}|<>])/.test(password)) {
      return 'Password must contain at least one special character';
    }
    return undefined;
  };

  // Name validation
  const validateName = (name: string, fieldName: string): string | undefined => {
    if (!name.trim()) {
      return `${fieldName} is required`;
    }
    if (name.trim().length < 2) {
      return `${fieldName} must be at least 2 characters`;
    }
    if (!/^[a-zA-Z\s'-]+$/.test(name.trim())) {
      return `${fieldName} can only contain letters, spaces, hyphens, and apostrophes`;
    }
    return undefined;
  };

  // Display name validation
  const validateDisplayName = (displayName: string): string | undefined => {
    if (!displayName.trim()) {
      return 'Display name is required';
    }
    if (displayName.trim().length < 2) {
      return 'Display name must be at least 2 characters';
    }
    if (displayName.trim().length > 50) {
      return 'Display name must be less than 50 characters';
    }
    return undefined;
  };

  // Validate single field
  const validateField = (name: keyof RegisterFormData, value: string): string | undefined => {
    switch (name) {
      case 'email':
        return validateEmail(value);
      case 'password':
        return validatePassword(value);
      case 'firstName':
        return validateName(value, 'First name');
      case 'lastName':
        return validateName(value, 'Last name');
      case 'displayName':
        return validateDisplayName(value);
      default:
        return undefined;
    }
  };

  // Handle input change
  const handleChange = (name: keyof RegisterFormData, value: string) => {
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
  const handleBlur = (name: keyof RegisterFormData) => {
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
      const fieldName = key as keyof RegisterFormData;
      const error = validateField(fieldName, formData[fieldName]);
      if (error) {
        newErrors[fieldName] = error;
        isValid = false;
      }
    });

    // Validate terms and conditions
    if (!acceptedTerms) {
      isValid = false;
    }

    setErrors(newErrors);
    setTouched({
      email: true,
      password: true,
      firstName: true,
      lastName: true,
      displayName: true,
    });
    return isValid;
  };

  // Handle form submission
  const handleSubmit = async () => {
    if (validateForm()) {
      // Dispatch the registration thunk
      await dispatch(registerUser(formData));
    }
  };

  // Render input field
  const renderInput = (
    name: keyof RegisterFormData,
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
            autoCapitalize={isPassword ? 'none' : name === 'email' ? 'none' : 'words'}
            autoCorrect={isPassword || name === 'email' ? false : true}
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
            Create Account
          </ThemedText>

          {error && (
            <ThemedView style={styles.apiErrorContainer}>
              <ThemedText style={styles.apiErrorText}>{error}</ThemedText>
            </ThemedView>
          )}

          {renderInput('firstName', 'First Name')}
          {renderInput('lastName', 'Last Name')}
          {renderInput('displayName', 'Display Name')}
          {renderInput('email', 'Email')}
          {renderInput('password', 'Password', true)}

          <ThemedView style={styles.termsContainer}>
            <TouchableOpacity
              style={styles.checkboxContainer}
              onPress={() => setAcceptedTerms(!acceptedTerms)}
              activeOpacity={0.7}>
              <ThemedView
                style={[
                  styles.checkbox,
                  {
                    backgroundColor: acceptedTerms ? tintColor : 'transparent',
                    borderColor: acceptedTerms ? tintColor : borderColor,
                  },
                ]}>
                {acceptedTerms && (
                  <ThemedText style={styles.checkmark}>✓</ThemedText>
                )}
              </ThemedView>
              <ThemedText style={styles.termsText}>
                I agree to the{' '}
                <ThemedText style={[styles.termsLink, { color: linkColor }]}>
                  Terms and Conditions
                </ThemedText>
              </ThemedText>
            </TouchableOpacity>
            {!acceptedTerms && Object.keys(touched).length > 0 && (
              <ThemedText style={styles.errorText}>
                You must accept the terms and conditions
              </ThemedText>
            )}
          </ThemedView>

          <TouchableOpacity
            style={[
              styles.submitButton,
              {
                backgroundColor: tintColor,
                opacity: isLoading || Object.keys(errors).length > 0 || !acceptedTerms ? 0.6 : 1,
              },
            ]}
            onPress={handleSubmit}
            activeOpacity={0.8}
            disabled={isLoading || !acceptedTerms}>
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <ThemedText style={styles.submitButtonText}>Register</ThemedText>
            )}
          </TouchableOpacity>

          <ThemedView style={styles.linkContainer}>
            <ThemedText style={styles.linkText}>Already have an account? </ThemedText>
            <Link href="/Authorizations/login" asChild>
              <TouchableOpacity>
                <ThemedText style={[styles.link, { color: linkColor }]}>
                  Sign In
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
    marginBottom: 32,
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
  termsContainer: {
    marginBottom: 20,
    marginTop: 8,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderRadius: 4,
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  termsText: {
    fontSize: 14,
    flex: 1,
    flexWrap: 'wrap',
  },
  termsLink: {
    fontSize: 14,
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
