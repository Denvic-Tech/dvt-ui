import React, { memo } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';

import { useCurrentUser } from '@/entities/user';

import type { ModulePermission } from '@/shared/gatewayClient';
import {
  can,
  isMasterFormsOnly,
  landingPath,
  localReturnUrl,
} from '@/shared/lib/permissions';
import { keepSettingsHash } from '@/shared/lib/settings-modal';

import { useAuth } from '@/contexts/AuthContext';

import { RouteFallback } from './RouteFallback';

type ProtectedRouteProps = {
  children: React.ReactNode;
} & (
  | { permission: ModulePermission; publicPage?: never }
  | { publicPage: 'sign_in' | 'always'; permission?: never }
);

export const ProtectedRoute = memo(function ProtectedRoute({
  children,
  permission,
  publicPage,
}: ProtectedRouteProps) {
  const { isAuthenticated, isAuthLoading } = useAuth();
  const { user, loading } = useCurrentUser(isAuthenticated);
  const location = useLocation();
  const [searchParams] = useSearchParams();

  if (isAuthLoading || (isAuthenticated && loading)) return <RouteFallback />;
  if (publicPage === 'always') {
    // The standalone setup and development pages must not mount in a forms-only session.
    if (isAuthenticated && isMasterFormsOnly(user?.permissions)) {
      return <Navigate to='/master-forms' replace />;
    }
    return <>{children}</>;
  }
  if (!isAuthenticated) {
    if (publicPage === 'sign_in') return <>{children}</>;
    const returnUrl =
      location.pathname + location.search + keepSettingsHash(location.hash);
    return (
      <Navigate
        to={'/sign_in?returnUrl=' + encodeURIComponent(returnUrl)}
        replace
      />
    );
  }

  const home = landingPath(user?.permissions);
  if (!home) return null; // The session boundary renders recovery and sign-out.
  if (publicPage === 'sign_in') {
    const url = localReturnUrl(searchParams.get('returnUrl'));
    return (
      <Navigate
        to={url === '/' || url.startsWith('/sign_in') ? home : url}
        replace
      />
    );
  }
  if (!permission || !can(user?.permissions, permission))
    return <Navigate to={home} replace />;
  return <>{children}</>;
});
