export function getAccess(user) {
  const groups = Array.isArray(user?.groups) ? user.groups : [];
  const isAdmin = user?.is_superuser === true || groups.includes('Admin');
  const canManageMessages = isAdmin || groups.includes('Staff');

  return {
    isAdmin,
    canManageMessages,
    home: isAdmin ? '/admin' : canManageMessages ? '/mensajes' : '/',
  };
}
