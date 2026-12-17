import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  getCurrentUserRequest,
  loginRequest,
  logoutRequest,
} from '../services/authService';
import {
  clearCsrfToken,
  registerUnauthorizedHandler,
} from '../services/apiClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState(null);

  const restoreSession = useCallback(async () => {
    setIsInitializing(true);
    try {
      const currentUser = await getCurrentUserRequest();
      setUser(currentUser);
      setAuthError(null);
    } catch {
      setUser(null);
      clearCsrfToken();
    } finally {
      setIsInitializing(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    return registerUnauthorizedHandler(() => {
      setUser(null);
      clearCsrfToken();
    });
  }, []);

  const login = useCallback(async ({ email, password }) => {
    setIsSubmitting(true);
    setAuthError(null);
    try {
      const loggedInUser = await loginRequest({ email, password });
      setUser(loggedInUser);
      return loggedInUser;
    } catch (error) {
      setAuthError(error.message || 'Authentication failed');
      throw error;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsSubmitting(true);
    try {
      await logoutRequest();
    } catch {
      // Clear local session state even if server token was already expired/revoked
    } finally {
      setUser(null);
      clearCsrfToken();
      setAuthError(null);
      setIsSubmitting(false);
    }
  }, []);

  const clearError = useCallback(() => setAuthError(null), []);

  const syncUser = useCallback((nextUser) => {
    if (nextUser) {
      setUser(nextUser);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isInitializing,
      isSubmitting,
      authError,
      login,
      logout,
      restoreSession,
      clearError,
      syncUser,
    }),
    [
      user,
      isInitializing,
      isSubmitting,
      authError,
      login,
      logout,
      restoreSession,
      clearError,
      syncUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
