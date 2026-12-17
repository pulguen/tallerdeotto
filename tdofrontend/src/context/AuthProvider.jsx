import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { onSessionEnd, recoverSession, signIn, signOut } from './customAxios';
import AuthContext from './AuthContext';
import { getAccess } from './access';

export default function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const recovery = useRef(null);
  const closing = useRef(false);

  useEffect(() => {
    let active = true;
    const unsubscribe = onSessionEnd(() => setUser(null));
    // StrictMode vuelve a montar el efecto con la misma promesa.
    recovery.current ??= recoverSession();
    recovery.current.then(profile => {
      if (active && profile) setUser(profile);
    }).catch(error => {
      if (active && error.response?.status !== 401) {
        console.warn('No se pudo recuperar la sesión.');
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = useCallback(async (username, password) => {
    try {
      const profile = await signIn(username, password);
      if (profile) setUser(profile);
    } catch (error) {
      if (error.response?.status === 401) throw new Error('Invalid credentials');
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    if (closing.current) return;
    closing.current = true;
    const result = signOut();
    navigate('/login', { replace: true });
    try {
      await result;
    } catch (error) {
      if (error.response?.status !== 401) {
        window.alert('Sesión cerrada en este dispositivo. No se pudo confirmar la revocación en el servidor.');
      }
    } finally {
      closing.current = false;
    }
  }, [navigate]);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, access: getAccess(user) }}>
      {children}
    </AuthContext.Provider>
  );
}
