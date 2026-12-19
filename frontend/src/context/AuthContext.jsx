import {
  createContext,
  useContext,
  useMemo,
  useState,
} from "react";

import {
  loginUser,
  getAuthToken,
  getStoredUser,
  setStoredUser,
  clearAuthSession,
} from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    if (getAuthToken()) {
      return getStoredUser();
    }
    return null;
  });

  const [loading, setLoading] = useState(false);

  async function login(credentials) {
    setLoading(true);
    try {
      const loggedInUser = await loginUser(credentials);
      setUser(loggedInUser.user);
      return loggedInUser.user;
    } finally {
      setLoading(false);
    }
  }

  function updateUser(updatedUser) {
    setUser(updatedUser);
    setStoredUser(updatedUser);
  }

  function logout() {
    clearAuthSession();
    setUser(null);
  }

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user && getAuthToken()),
      login,
      updateUser,
      logout,
    }),
    [user, loading]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return context;
}
