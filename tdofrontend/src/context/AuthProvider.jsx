import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from './customAxios';
import AuthContext from './AuthContext';
import { getAccess } from './access';

async function refreshAccess() {
  const { data } = await axios.post('users/token/refresh/', {}, { skipAuth: true });
  window.accessToken = data.access;
}

async function fetchProfile() {
  const { data } = await axios.get('users/me/');
  return data;
}

export default function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const recovery = useRef(null);

  useEffect(() => {
    // StrictMode puede repetir el efecto. El refresh rota la cookie una sola vez.
    let active = true;
    recovery.current ??= refreshAccess().then(fetchProfile);
    recovery.current.then(profile => {
      if (active) setUser(profile);
    }).catch(() => {
      if (active) window.accessToken = null;
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const login = useCallback(async (username, password) => {
    const { data } = await axios.post(
      'users/token/', { username, password }, { skipAuth: true }
    );
    window.accessToken = data.access;
    try {
      setUser(await fetchProfile());
    } catch (error) {
      window.accessToken = null;
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await axios.post('users/logout/');
    } catch (error) {
      try {
        if (error.response?.status !== 401) throw error;
        await refreshAccess();
        await axios.post('users/logout/');
      } catch (retryError) {
        if (![400, 401].includes(retryError.response?.status)) {
          window.alert('No se pudo cerrar la sesión. Volvé a intentarlo.');
          return;
        }
      }
    } finally {
      setLoading(false);
    }
    window.accessToken = null;
    setUser(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, access: getAccess(user) }}>
      {children}
    </AuthContext.Provider>
  );
}
