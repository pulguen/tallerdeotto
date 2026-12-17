import { useEffect, useRef } from 'react';
import { useAuth } from '../context/useAuth';
import { currentSessionVersion } from '../context/customAxios';
import { INACTIVITY_TIMEOUT, watchInactivity } from './inactivity';

export default function useAutoLogout(timeout = INACTIVITY_TIMEOUT) {
  const { user, logout } = useAuth();
  const currentLogout = useRef(logout);

  useEffect(() => {
    currentLogout.current = logout;
  }, [logout]);

  useEffect(() => {
    if (user) return watchInactivity(() => currentLogout.current(), timeout, currentSessionVersion);
  }, [user, timeout]);
}
