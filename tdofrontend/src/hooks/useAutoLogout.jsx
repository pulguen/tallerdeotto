import { useEffect, useRef } from 'react';
import { useAuth } from '../context/useAuth';
import { watchInactivity } from './inactivity';

export default function useAutoLogout(timeout = 15 * 60 * 1000) {
  const { user, logout } = useAuth();
  const currentLogout = useRef(logout);

  useEffect(() => {
    currentLogout.current = logout;
  }, [logout]);

  useEffect(() => {
    if (user) return watchInactivity(() => currentLogout.current(), timeout);
  }, [user, timeout]);
}
