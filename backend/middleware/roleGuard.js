/**
 * Role-based access control middleware factory.
 * Usage:
 *   router.post('/users', requireRole('super_admin'), handler);
 *   router.get('/x', requireRole(['super_admin', 'admin']), handler);
 */
const requireRole = (allowedRoles) => {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. This action requires one of: ${roles.join(', ')}.`,
      });
    }

    next();
  };
};

/**
 * Check if a user can create another user with a given role.
 * Rules:
 *  - super_admin can create: super_admin, admin, commander, officer
 *  - admin can create: officer ONLY
 *  - others can't create users
 */
const canCreateRole = (creatorRole, targetRole) => {
  if (creatorRole === 'super_admin') {
    return ['super_admin', 'admin', 'commander', 'officer'].includes(targetRole);
  }
  if (creatorRole === 'admin') {
    return targetRole === 'officer';
  }
  return false;
};

/**
 * Check if a user can manage (edit/delete/suspend) another user.
 * Rules:
 *  - super_admin can manage anyone (except self for some actions)
 *  - admin can manage officers only (not other admins, commanders, or super_admins)
 *  - others can't manage users
 */
const canManageUser = (managerRole, targetRole) => {
  if (managerRole === 'super_admin') {
    return true;
  }
  if (managerRole === 'admin') {
    return targetRole === 'officer';
  }
  return false;
};

module.exports = { requireRole, canCreateRole, canManageUser };
